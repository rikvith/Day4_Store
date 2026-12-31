import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import {rateLimit} from "express-rate-limit";
import {Product,Group,Supplier,User,seed,matches} from "./data.js";

const app=express();
const {JWT_SECRET,MONGO_URI,PORT}=process.env;
if (!JWT_SECRET || !MONGO_URI) {
    throw Error("Missing environment variables");
}
app.use(cors({origin:"http://localhost:5173"}));
app.use(express.json({limit:"10kb"}));
const invalid=(res,error)=>res.status(400).json({error});
app.get("/api/health",(_,res)=>res.json({database:mongoose.connection.readyState===1?"connected":"offline"}));
app.post("/api/login",rateLimit({windowMs:60000,limit:12, message:{error:"Wait one minute before you retry."}}),async(req,res)=>{
  const {username,password}=req.body??{};
  if(typeof username!=="string" || typeof password!=="string" || password.length>128)
    return invalid(res,"Enter the lab username and password.");
  const user=await User.findOne({username}).select("+hash");
  if(!user || !(await matches(password,user.hash)))
    return res.status(401).json({error:"Check your username and password."});
  const token=jwt.sign({sub:user.id},JWT_SECRET,{algorithm:"HS256",expiresIn:"1h"});
  res.json({token,role:user.role,username});
});
// Every API route below this line requires a verified token.
app.use("/api",async(req,res,next)=>{
  try {
    const token=req.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
    const claims=jwt.verify(token,JWT_SECRET,{algorithms:["HS256"]});
    req.user=await User.findById(claims.sub).orFail();
    next();
  } catch {
    res.status(401).json({error:"Please sign in again."});
  }
});
function allow(...roles){
  return (req,res,next)=>{
    if(!roles.includes(req.user.role))return res.status(403).json({error:"Your role cannot do this."});
    next();
  };
}
const edit=allow("Admin","Manager");
const admin=allow("Admin");
const text=x=>typeof x==="string"?x.trim():"";
const valid=x=>typeof x==="string" && mongoose.isObjectIdOrHexString(x);
const whole=x=>Number.isInteger(x)&&x>=0&&x<=1000000;
const lowStock={ $expr: { $lte: ["$stock", "$minimum"] } };
// Only admin deletes. An existing product must keep its links.
for(const [path,Model,field] of [["categories",Group,"category"],["suppliers",Supplier,"supplier"]]){
  const route="/api/"+path;
  app.get(route,async(req,res)=>res.json(await Model.find().sort({name:1})));
  app.post(route,edit,async(req,res)=>{
    const name=text(req.body?.name);
    if(!name||name.length>30)return invalid(res,"Use a name of 1 to 30 characters.");
    res.status(201).json(await Model.create({name}));
  });
  app.patch(route+"/:id",edit,async(req,res)=>{
    const name=text(req.body?.name);
    if(!name||name.length>30||!valid(req.params.id))return invalid(res,"Check the record and name.");
    res.json(await Model.findByIdAndUpdate(req.params.id,{name},{returnDocument:"after"}).orFail());
  });
  app.delete(route+"/:id",admin,async(req,res)=>{
    if(!valid(req.params.id))return invalid(res,"Check the record.");
    if(await Product.exists({[field]:req.params.id}))return res.status(409).json({error:"A product still uses this record."});
    await Model.findByIdAndDelete(req.params.id).orFail();
    res.json({deleted:true});
  });
}
app.get("/api/products",async(req,res)=>{
  const {q="",category="",level="",page="1"}=req.query;
  if(typeof q!=="string"||q.length>36||typeof page!=="string"||!/^[1-9][0-9]{0,4}$/.test(page))
    return invalid(res,"Check the name or page number.");
  const filter={};
  if(q.trim()){
    const safe=q.trim().replace(/[.*+?^\x7b\x7d()|[\]\\]/g,"\\$&");
    filter.$or=[{name:{$regex:safe,$options:"i"}},{code:{$regex:safe,$options:"i"}}];
  }
  if(category){
    if(!valid(category))return invalid(res,"Check the category.");
    filter.category=category;
  }
  if(level==="Low")Object.assign(filter,lowStock);
  if(level==="Available")filter.$expr={$gt:["$stock","$minimum"]};
  const rows=await Product.find(filter).select("-moves").sort({code:1})
    .skip((Number(page)-1)*2).limit(2).populate("category supplier","name");
  res.json({rows,total:await Product.countDocuments(filter)});
});
app.get("/api/products/:id",async(req,res)=>{
  res.json(await Product.findById(req.params.id).populate("category supplier","name").orFail());
});
async function details(req,res,next){
  const {category,supplier,price,minimum}=req.body??{};
  const name=text(req.body?.name),code=text(req.body?.code).toUpperCase();
  if(!/^P[0-9]{3}$/.test(code)||!name||name.length>32)return invalid(res,"Use P and three digits, plus a product name.");
  if(!whole(price)||price===0||!whole(minimum))return invalid(res,"Use a positive whole price and a nonnegative minimum.");
  if(!valid(category)||!valid(supplier)||!await Group.exists({_id:category})||!await Supplier.exists({_id:supplier}))
    return invalid(res,"Select a category and a supplier.");
  req.record={code,name,price,minimum,category,supplier};
  next();
}
app.post("/api/products",edit,details,async(req,res)=>{
  res.status(201).json(await Product.create({...req.record,stock:0}));
});
app.put("/api/products/:id",edit,details,async(req,res)=>{
  const saved=await Product.findOneAndUpdate({_id:req.params.id,code:req.record.code},
    {$set:req.record},{returnDocument:"after"});
  if(!saved)return invalid(res,"Keep the original product code.");
  res.json(saved);
});
app.delete("/api/products/:id",admin,async(req,res)=>{
  const removed=await Product.findOneAndDelete({_id:req.params.id,stock:0,"moves.0":{$exists:false}});
  if(!removed)return res.status(409).json({error:"Only unused products with zero stock can be deleted."});
  res.json({deleted:true});
});
app.post("/api/products/:id/stock",allow("Admin","Manager","Staff"),async(req,res)=>{
  const {kind,qty}=req.body??{};
  if(!["IN","OUT"].includes(kind)||!whole(qty)||qty<1)return invalid(res,"Enter a positive whole quantity.");
  const change=kind==="IN"?qty:-qty;
  const filter={_id:req.params.id};
  if(kind==="OUT")filter.stock={$gte:qty};
  else filter.stock={$lte:1000000-qty};
  const move={kind,qty,by:req.user.username,at:new Date()};
  const saved=await Product.findOneAndUpdate(filter,
    {$inc:{stock:change},$push:{moves:move}},{returnDocument:"after"});
  if(!saved)return res.status(409).json({error:kind==="OUT"?"Not enough stock.":"Check product or stock limit."});
  res.json({stock:saved.stock,low:saved.stock<=saved.minimum});
});
app.get("/api/report",async(req,res)=>{
  const groups=await Product.aggregate([
    {$group:{_id:"$category",count:{$sum:1},units:{$sum:"$stock"},
      value:{$sum:{$multiply:["$price","$stock"]}}}}
  ]);
  const categories=await Group.find().sort({name:1});
  const report=categories.map(c=>{
    const row=groups.find(x=>x._id.equals(c._id));
    return {name:c.name,count:row?.count??0,units:row?.units??0,value:row?.value??0};
  });
  const sum=field=>report.reduce((n,row)=>n+row[field],0);
  const alerts=await Product.find(lowStock).sort({code:1}).select("code name stock minimum");
  res.json({products:sum("count"),units:sum("units"),value:sum("value"),alerts,report});
});
app.use((err,req,res,next)=>{
  if(err.code===11000)return res.status(409).json({error:"That name or product code already exists."});
  if(err.name==="CastError"||err.status===400)return invalid(res,"Check your input.");
  if(err.name==="DocumentNotFoundError")return res.status(404).json({error:"Record not found."});
  res.status(500).json({error:"Check the backend terminal and MongoDB."});
});
try {
    await mongoose.connect(MONGO_URI, {
        serverSelectionTimeoutMS: 5000
    });

    await seed();

    console.log("MongoDB connected");

    const port = process.env.PORT || 5080;

    app.listen(port, "0.0.0.0", () => {
        console.log(`API running on port ${port}`);
    });

} catch (e) {
    console.error("Startup failed:", e.message);
    process.exit(1);
}
