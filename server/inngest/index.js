import { Inngest } from "inngest";
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import LeaveApplication from "../models/LeaveApplication.js";
import sendEmail from "../config/nodemailer.js";

// Create a client to send and receive events
export const inngest = new Inngest({ id: "fullstack-ems" });

// Auto check out for employee
const autoCheckOut = inngest.createFunction(
  { id: "auto-check-out", triggers: [{event: "employee/check-out"}]},
  async ({ event, step }) => {
    const {employeeId, attendanceId} = event.data
    await step.sleepUntil("wait-for-the-9-hours", new Date(new Date().getTime() + 9 * 60 * 1000))

    // get attendance date
    let attendance = await Attendance.findById(attendanceId)

    if(!attendance?.checkOut){
        // get Employee Data
        const employee = await Employee.findById(employeeId)

        // send remainder email
        await sendEmail({
            to: employee.email,
            subject: "Attendance check-out Reminder",
            body: `<div style="max-width: 600px;">
            <h2> Hi, ${employee.firstName}</h2>
            <p style="font-size:16px;"> You have a Check-in in ${employee.department} today:</p>
            <p style="font-size:18px; font-width:bold; color:#007bff; margin: 8px 0;"> ${attendance?.checkIn?.toLocaleDateString()}</p>
            <p style="font-size:16px;"> Please make sure to Check-out in one hours.</p>
            <p style="font-size:16px;">If You have any questions, Please contact your admin.</p>
            <br />
            <p style="font-size:16px;">Best Regards,</p>
            <p style="font-size:16px;">EMS</p>
            </div>`
        })

        // after 10 hours, mark attendance as checked out with status "late"
        await step.sleepUntil("wait-for-the-1-hour", new Date(new Date().getTime() + 1 * 60 * 60 * 1000))

        attendance = await Attendance.findById(attendanceId)

        if(!attendance?.checkOut){
            attendance.checkOut = new Date(attendance.checkIn).getTime() + 4 * 60 * 60 * 1000;
            attendance.workingHours = 4;
            attendance.dayType = 'Half Day';
            attendance.status = 'LATE'
            await attendance.save();
        }
    }
  },
);


// Send Email to admin if admin does not take action on leave application within 24 hours
const leaveApplicationReminder = inngest.createFunction(
  { id: "levave-application-reminter",triggers:[{event: "leave/pending"}]},
  async ({event, step}) =>{
    const {leaveApplicationId} = event.data;

    // wait for 24 hours
    await step.sleepUntil("wait-for-the-24-hours", new Date(new Date().getTime() + 24 * 60 * 60 * 1000))

    const leaveApplication = await LeaveApplication.findById(leaveApplicationId);

    if(leaveApplication?.status === 'PENDING'){
        const employee = await Employee.findById(leaveApplication.employeeId)
        //  send emai
        await sendEmail({
            to: process.env.ADMIN_EMAIL,
            subject: `Leave Application Remainder`,
            body: `<div style="max-width:600px;">
                <h2> Hi, Admin</h2>
                <p style="font-size:16px;"> You have a leave application in ${employee.department} today: </p>
                <p style="font-size:18px; font-width:bold; color: #007bff; margin:8px 0;">${leaveApplication?.startDate?.toLocaleDateString()}</p>
                <p style="font-size:16px;"> please make sure to take action on this leave application.</p>
                <br />
                <p style="font-size:16px;"> Best Regards,</p>
                <p style="font-size:16px;"> EMS </p>
            </div>`
        })
    }
  }
);

// Cron check attendance at 11:30 AM IST (6:00 UTC) and email absent employee
const attendanceReminderCron = inngest.createFunction(
  { id: "attendance-reminder-cron", triggers: [{cron: "TZ=Asia/Kolkata 30 11 * * *"}]},
  async ({event, step}) =>{
    // step 1 Get today date range
    const today = await step.run("get-today-date", () =>{
        const startUTC = new Date(new Date().toLocaleDateString('en-CA', {timeZone: "Asia/Kolkata"}) + "T00:00:00+05:30")
        const endUTC = new Date(startUTC.getTime() + 24 * 60 * 60 * 1000)
        return {startUTC: startUTC.toISOString(), endUTC: endUTC.toISOString()}
    })

    // stem 2 get all active , non -deleted employee
    const activeEmployees = await step.run("get-active-employee", async () =>{
        const employee = await Employee.find({
            isDeleted : false,
            employeeStatus: 'ACTIVE',

        }).lean();
        return employee.map((e) => ({
            _id: e._id.toString(),
            firstName: e.firstName,
            lastName: e.lastName,
            email: e.email,
            department: e.department
        }))
    })
    // step 3 get employee ids on approved leaves
    const onLeaveIds = await step.run("get-on-leave-ids", async () =>{
        const leaves = await LeaveApplication.find({
            status: 'APPROVED',
            startDate : {$lte : new Date(today.endUTC)},
            endDate: {$gte : new Date(today.startUTC)},
        }).lean();
        return leaves.map((l) => l.employeeId.toString())
    })

    // step 4 
    const checkedInIds = await step.run("get-check-in-ins", async () =>{
        const attendance = await Attendance.find({
            date: {$gte: new Date(today.startUTC), $lt: new Date(today.endUTC)},
        }).lean();
        return attendance.map((a) => a.employeeId.toString())
    })

    // step 5
    const absentEmployees = activeEmployees.filter((emp) => !onLeaveIds.includes(emp._id) && !checkedInIds.includes(emp._id))

    // step 6
    if(absentEmployees.length >0){
        await step.run("send-reminder-emails", async () =>{
            const emailPromises = absentEmployees.map((emp) =>{
                // send email
                sendEmail({
                    to:emp.email,
                    subject: "Attendance Reminder - Please Mark your attendance",
                    body:`
                    <div style="max-width:600px; font-family:Arial, sans-serif;">
                        <h2>Hi, ${emp.firstName}</h2>
                        <p style="font-size:16px;">We noticed you have not marked your attendance yet today:</p>
                        <p style="font-size:16px;">The deadline was <strong> 11:30 AM </strong> and your attendance is still missing.</p>
                        <p style="font-size:16px;">Please check In as soon as possible or contact your admin if you are facing any issues.</p>
                        <br />
                        <p style="font-size:14px; color:#666;"> Department: ${emp.department}</p>
                        <br />
                        <p style="font-size:16px;"> Best Regards,</p>
                        <p style="font-size:16px;"><strong>QuickEMS</strong></p>
                    </div>
                    `
                })

            })
        })
    }

    return {totalActive: activeEmployees.length, onLeave: onLeaveIds.length, checkedIn: checkedInIds.length, absent: absentEmployees.length}
  }
);


// Create an empty array where we'll export future Inngest functions
export const functions = [autoCheckOut, leaveApplicationReminder, attendanceReminderCron];