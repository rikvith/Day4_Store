import mongoose from "mongoose";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
const derive = promisify(scrypt);
const options = {N:131072,r:8,p:1,maxmem:256*1024*1024};
const unique = {type:String,unique:true,required:true};
export async function hashPassword(password){
  const salt=randomBytes(16).toString("hex");
  const key=await derive(password,salt,64,options);
  return salt+":"+key.toString("hex");
}
export async function matches(password,hash){
  const [salt,stored]=hash.split(":");
  const check=await derive(password,salt,64,options);
  return timingSafeEqual(check,Buffer.from(stored,"hex"));
}
export const Group=mongoose.model("Category",{name:unique});
export const Supplier=mongoose.model("Supplier",{name:unique});
export const User=mongoose.model("User",{username:unique,role:String,hash:{type:String,select:false}});
export const Product=mongoose.model("Product",{
  code:unique,name:String,price:Number,stock:Number,minimum:Number,
  category:{type:mongoose.Schema.Types.ObjectId,ref:"Category"},
  supplier:{type:mongoose.Schema.Types.ObjectId,ref:"Supplier"},
  moves:[{kind:String,qty:Number,by:String,at:Date}]
});
const Setup=mongoose.model("Setup",{label:String});
export async function seed(){
  await Promise.all([User,Product,Group,Supplier].map(m=>m.init()));
  if(await Setup.exists({label:"ready"}))return;
  if(await User.exists({})||fs.existsSync("logins.txt"))throw Error("Check the lab database and logins.txt with your instructor.");
  const logins=[];
  for(const [username,role] of [["admin","Admin"],["manager","Manager"],["staff","Staff"]]){
    const password=randomBytes(12).toString("hex");
    await User.create({username,role,hash:await hashPassword(password)});
    logins.push(username+"  "+password);
  }
  fs.writeFileSync("logins.txt",logins.join("\n")+"\n",{flag:"wx",mode:0o600});
  const c=await Group.create([{name:"Stationery"},{name:"Electronics"}]);
  const s=await Supplier.create([{name:"Campus Paper"},{name:"Metro Tech"}]);
  await Product.create([
    ["P101","Notebook",0,40,12,3],["P102","Blue Pen",0,10,4,5],
    ["P103","USB Cable",1,100,6,3],["P104","Mouse",1,300,2,2]
  ].map(([code,name,i,price,stock,minimum])=>({code,name,price,stock,minimum,
    category:c[i]._id,supplier:s[i]._id,moves:[]})));
  await Setup.create({label:"ready"});
  console.log("First run: see backend/logins.txt for local demo logins.");
}
