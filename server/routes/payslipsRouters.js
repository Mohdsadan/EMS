import { Router } from "express";
import { protect, protectAdmin } from "../middleware/auth.js";
import { cratePaysip, getPayslipById, getPayslips } from "../controllers/payslipController.js";

const payslipRouter = Router()

payslipRouter.post("/", protect, protectAdmin, cratePaysip)
payslipRouter.get('/', protect, getPayslips)
payslipRouter.get("/:id", protect, getPayslipById)

export default payslipRouter;