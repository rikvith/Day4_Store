import React,{useState,useEffect} from "react";

const api="http://127.0.0.1:5080/api";
async function send(path,token,method="GET",data){
  const headers={};
  if(token) headers.Authorization="Bearer "+token;
  if(data) headers["Content-Type"]="application/json";
  const result=await fetch(api+path,{method,headers,body:JSON.stringify(data)});
  const reply=await result.json();
  if(!result.ok)throw Error(reply.error || "Check the request.");
  return reply;
}

export default function App(){
  const [user,setUser]=useState(null);
  const [notice,tell]=useState("");
  async function login(e){
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.target));
    try{
      const result=await send("/login",null,"POST",fields);
      setUser(result);
      tell("");
    }catch(err){tell(err.message)}
  }
  if(!user)return <main className="login">
    <h1>Campus Store sign in</h1>
    <form onSubmit={login}>
      <label>Username<input name="username" autoComplete="username" required/></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required/></label>
      <button>Sign in</button>
    </form><p role="status">{notice}</p>
  </main>;
  return <Store user={user} logout={()=>setUser(null)}/>;
}
const money=n=>"₹"+n.toLocaleString("en-IN");
const blank={code:"",name:"",price:0,minimum:2,category:"",supplier:""};
const all={q:"",category:"",level:"",page:1};
function Store({user,logout}){
  const admin=user.role==="Admin",edit=user.role!=="Staff";
  const [tab,open]=useState("Dashboard");
  const [msg,tell]=useState("");
  const [state,setState]=useState(null);
  const [cats,categories]=useState([]),[sources,suppliers]=useState([]);
  const [query,setQuery]=useState(all);
  const [draft,change]=useState(null);
  const [selected,select]=useState(null);
  const [tick,reload]=useState(0);
  const [busy,wait]=useState(false);
  const request=(path,method,body)=>send(path,user.token,method,body);
  const products="/products?"+new URLSearchParams(query);
  const path={Dashboard:"/report",Products:products,Categories:"/categories",Suppliers:"/suppliers",Stock:"/products/"+selected}[tab];
  useEffect(()=>{
    let active=true;
    async function load(){
      try{
        const [result,c,s]=await Promise.all([request(path),request("/categories"),request("/suppliers")]);
        if(!active)return;
        setState(result);categories(c);suppliers(s);
      }catch(err){if(active)tell(err.message)}
    }
    load();
    return ()=>{active=false};
  },[path,tick]);
  function go(t,id=null){
    setState(null);change(null);tell("");setQuery(all);select(id);open(t);reload(x=>x+1);
  }
  async function save(url,method,data,success){
    if(busy)return;
    wait(true);
    try{
      const result=await request(url,method,data);
      tell(typeof success==="function"?success(result):success);
      if(tab==="Products")setQuery(all);
      change(null);reload(x=>x+1);
    }catch(err){tell(err.message)}finally{wait(false)}
  }
  function saveProduct(e){
    e.preventDefault();
    const {_id,code,name,price,minimum,category,supplier}=draft;
    save("/products"+(_id?"/"+_id:""),_id?"PUT":"POST",
      {code,name,price,minimum,category,supplier},code+" saved. Search by code to check the record.");
  }
  function stock(e){
    e.preventDefault();
    const form=e.currentTarget;
    const kind=form.kind.value,qty=Number(form.qty.value);
    save("/products/"+selected+"/stock","POST",{kind,qty},r=>{
      form.reset();
      return "Saved. New stock: "+r.stock+(r.low?". Low stock.":".");
    });
  }
  const filter=fields=>setQuery({...query,...fields,page:1});
  function choices(list){return list.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}
  function field(label,key,number=false){
    return <label>{label}<input required type={number?"number":"text"} value={draft[key]} onChange={e=>change({...draft,[key]:number && e.target.value!=="" ? e.target.valueAsNumber : e.target.value})}
      readOnly={key==="code" && !!draft._id} min={key==="price"?1:0} max={1000000} maxLength={key==="code"?4:32} step={1}/></label>
  }
  function remove(url){
    if(window.confirm("Delete this practice record?"))save(url,"DELETE",null,"Record deleted.");
  }
  function folder(){
    const type=tab==="Categories"?"category":"supplier",url="/"+tab.toLowerCase();
    return <>
      {edit&&<form onSubmit={e=>{e.preventDefault();save(url+(draft?"/"+draft._id:""),draft?"PATCH":"POST",{name:e.target.elements.record.value},"Saved.")}} key={draft?draft._id:tick}>
        <label>{tab==="Categories"?"Category":"Supplier"} name<input name="record" required maxLength={30} defaultValue={draft?.name??""}/></label>
        <button disabled={busy}>{draft?"Save changes":"Add "+type}</button>
        {draft&&<button type="button" className="light" onClick={()=>change(null)}>Cancel</button>}
      </form>}
      <table><thead><tr><th>Name</th>{edit&&<th>Actions</th>}</tr></thead><tbody>
        {state.map(row=><tr key={row._id}><td>{row.name}</td>{edit&&<td><button onClick={()=>change(row)}>Edit</button>
          {admin&&<button className="remove" onClick={()=>remove(url+"/"+row._id)}>Delete</button>}</td>}</tr>)}
      </tbody></table>
    </>
  }
  function catalogue(){
    if(draft)return <form onSubmit={saveProduct}>
      {field("Code","code")}{field("Product name","name")}
      <label>Category<select value={draft.category} onChange={e=>change({...draft,category:e.target.value})} required>
        <option value="">Select category</option>{choices(cats)}</select></label>
      <label>Supplier<select value={draft.supplier} onChange={e=>change({...draft,supplier:e.target.value})} required>
        <option value="">Select supplier</option>{choices(sources)}</select></label>
      {field("Unit price (₹)","price",true)}{field("Minimum stock","minimum",true)}
      <button disabled={busy}>Save product</button><button type="button" className="light" onClick={()=>{tell("");change(null)}}>Cancel</button>
    </form>;
    return <>
      <div className="filters">
        <label>Search name or code<input value={query.q} onChange={e=>filter({q:e.target.value})} maxLength={32}/></label>
        <label>Category<select value={query.category} onChange={e=>filter({category:e.target.value})}>
          <option value="">All categories</option>{choices(cats)}</select></label>
        <label>Stock level<select value={query.level} onChange={e=>filter({level:e.target.value})}>
          <option value="">All levels</option><option value="Low">Low stock</option><option value="Available">Above minimum</option></select></label>
        <button className="light" onClick={()=>{setQuery(all);tell("")}}>Clear</button>
        {edit&&<button onClick={()=>{tell("");change(blank)}}>Add product</button>}
      </div>
      <table><thead><tr>{["Code","Product","Category","Price","Stock","Actions"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{state.rows.map(r=><tr key={r.code}><td>{r.code}</td><td>{r.name}</td><td>{r.category.name}</td><td>{money(r.price)}</td>
        <td>{r.stock}{r.stock<=r.minimum&&<strong className="low"> Low</strong>}</td>
        <td><button onClick={()=>go("Stock",r._id)}>Stock</button>{edit&&<button className="light" onClick={()=>{tell("");change({...r,category:r.category._id,supplier:r.supplier._id})}}>Edit</button>}
        {admin&&<button className="remove" onClick={()=>remove("/products/"+r._id)}>Delete</button>}</td></tr>)}</tbody></table>
      <div className="pages"><button className="light" disabled={query.page===1} onClick={()=>setQuery({...query,page:query.page-1})}>Previous</button>
      {state.total?state.total+(state.total===1?" match, page ":" matches, page ")+query.page+" of "+Math.ceil(state.total/2):"No matches"}
      <button disabled={query.page*2>=state.total} onClick={()=>setQuery({...query,page:query.page+1})}>Next</button></div>
    </>
  }
  function movements(){
    return <>
      <p>{state.code}: {state.name} at {money(state.price)} per unit. Supplier: {state.supplier.name}.</p>
      <p><b>On hand: {state.stock}</b> &nbsp; Minimum: {state.minimum} &nbsp; {state.stock<=state.minimum&&<strong className="low">Low stock</strong>}</p>
      <form onSubmit={stock}>
        <label>Movement<select name="kind"><option value="IN">Stock in</option><option value="OUT">Stock out</option></select></label>
        <label>Quantity<input type="number" name="qty" min="1" max="1000000" step="1" required/></label>
        <button disabled={busy}>Save movement</button>
      </form>
      <h2>Stock history</h2>
      {state.moves.length===0?<p>No movements yet.</p>:<table><thead><tr><th>Time</th><th>Type</th><th>Units</th><th>User</th></tr></thead>
      <tbody>{[...state.moves].reverse().map(m=><tr key={m._id}><td>{new Date(m.at).toLocaleString("en-IN")}</td><td>{m.kind}</td><td>{m.qty}</td><td>{m.by}</td></tr>)}</tbody></table>}
    </>
  }
  function report(){
    return <>
      <div className="stats"><div>Products<b>{state.products}</b></div><div>Units on hand<b>{state.units}</b></div>
        <div>Inventory value<b>{money(state.value)}</b></div><div>Low stock<b>{state.alerts.length}</b></div></div>
      <h2>Category report</h2>
      <table><thead><tr><th>Category</th><th>Products</th><th>Units</th><th>Value</th></tr></thead>
      <tbody>{state.report.map(r=><tr key={r.name}><td>{r.name}</td><td>{r.count}</td><td>{r.units}</td><td>{money(r.value)}</td></tr>)}</tbody></table>
      <h2>Low stock alerts</h2>
      {state.alerts.length?state.alerts.map(r=><p key={r.code}>{r.code} {r.name}: {r.stock} left (minimum {r.minimum})</p>):<p>All products are above minimum.</p>}
    </>
  }
  return <main>
    <header><strong>Campus Store</strong>{user.role}<button className="light" onClick={logout}>Sign out</button></header>
    <nav>{["Dashboard","Products","Categories","Suppliers"].map(t=><button className={t===tab?"":"light"} key={t} onClick={()=>go(t)}>{t}</button>)}</nav>
    <h1>{tab==="Products"&&draft?(draft._id?"Edit product":"Add product"):tab==="Stock"?"Stock movements":tab}</h1>
    {msg&&<p role="status">{msg}</p>}
    {state&&(tab==="Dashboard"?report():tab==="Products"?catalogue():tab==="Stock"?movements():folder())}
  </main>
}
