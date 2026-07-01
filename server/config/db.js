import mongoose from 'mongoose'

const connectDB = async () =>{
    try{
        mongoose.connection.on('connected', () => console.log("Database connencted"))
        await mongoose.connect(process.env.MONGODB_URL)
    }catch (err){
        console.log("Database connection failed", err.message)
    }
}

export default connectDB;