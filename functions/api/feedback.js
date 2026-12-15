const subjects = new Set(["piano","midi","scores","theatre","sibelius","feedback","other"]);
function reply(status, id) {
  return Response.json(id ? {id} : {status}, {status, headers:{
    "Cache-Control":"no-store", "X-Robots-Tag":"noindex", "X-Content-Type-Options":"nosniff"
  }});
}
export async function onRequestPost({request,env}){
  const origin=request.headers.get("Origin");
  if(origin!==new URL(request.url).origin)return reply(403);
  if(!env.FEEDBACK_DB||!env.TURNSTILE_SECRET||!env.FEEDBACK_EMAIL_TOKEN||!env.CLOUDFLARE_ACCOUNT_ID||!env.FEEDBACK_EMAIL_FROM)return reply(503);
  if(!(request.headers.get("content-type")||"").startsWith("application/x-www-form-urlencoded"))return reply(415);
  const limit=40000;
  if(Number(request.headers.get("content-length"))>limit)return reply(413);
  if(!request.body)return reply(400);
  const reader=request.body.getReader();
  let length=0,raw="";
  const decoder=new TextDecoder();
  try{
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();return reply(413);}raw+=decoder.decode(value,{stream:true});}
    raw+=decoder.decode();
  }catch{return reply(400);}
  const fields=new URLSearchParams(raw);
  if(fields.get("website"))return reply(400);
  const name=(fields.get("name")||"").trim(),email=(fields.get("email")||"").trim(),subject=fields.get("subject")||"",token=fields.get("cf-turnstile-response")||"";
  let message=(fields.get("message")||"").trim();
  if(subject==="sibelius" && fields.get("enquiry_type")==="site-licence"){
    const school=(fields.get("school")||"").trim(), seats=(fields.get("seats")||"").trim(), platform=(fields.get("platform")||"").trim(), requirement=(fields.get("requirement")||"").trim();
    if(!school||school.length>180||/[\x00-\x1f\x7f]/.test(school)|| (seats && !/^[1-9]\d{0,4}$/.test(seats)) || !["","Windows","Mac","Both","Not sure"].includes(platform)||!["","New licence","Additional seats","Upgrade or renewal","Installation support","Not sure"].includes(requirement)||message.length<5||message.length>2400)return reply(400);
    message=["School or college: "+school,"Seats: "+(seats||"Not sure"),"Platform: "+(platform||"Not specified"),"Requirement: "+(requirement||"Not specified"),"",message].join("\n");
  }
  if(!name||/[\x00-\x1f\x7f]/.test(name)||/[\x00-\x1f\x7f,;<>"]/.test(email)||name.length>100||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!subjects.has(subject)||message.length<5||message.length>3000||!token||token.length>2048)return reply(400);
  try{
    const verify=new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token});
    const result=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:verify,signal:AbortSignal.timeout(8000)});
    if(!result.ok)throw new Error("Verification unavailable");
    const v=await result.json();
    if(!v.success||v.hostname!==new URL(request.url).hostname||v.action!=="feedback")return reply(403);
    const id=crypto.randomUUID();
    // Atomic admission: at most 3 messages per email per hour and 100 total per UTC day.
    const now=new Date();
    const hourAgo=new Date(now.getTime()-3600000).toISOString();
    const dayStart=now.toISOString().slice(0,10)+"T00:00:00.000Z";
    const stored=await env.FEEDBACK_DB.prepare("INSERT INTO feedback (id, created_at, name, email, subject, message) SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM feedback WHERE created_at >= ? AND lower(email)=lower(?)) < 3 AND (SELECT COUNT(*) FROM feedback WHERE created_at >= ?) < 100").bind(id,now.toISOString(),name,email,subject,message,hourAgo,email,dayStart).run();
    if(!stored.success)throw new Error("Storage unavailable");
    if(stored.meta.changes!==1)return reply(429);
    let status="unconfirmed", http=null, code=null, messageId=null;
    // Store first: notification failure must never lose a valid enquiry.
    try {
      if(!env.FEEDBACK_EMAIL_TOKEN||!env.CLOUDFLARE_ACCOUNT_ID||!env.FEEDBACK_EMAIL_FROM)throw new Error("Email configuration missing");
      const recipient="info@montgomerygroup.se";
      const notification=await fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+"/email/sending/send",{
        method:"POST", redirect:"manual",
        headers:{"Authorization":"Bearer "+env.FEEDBACK_EMAIL_TOKEN.trim(),"Content-Type":"application/json"},
        body:JSON.stringify({to:recipient,from:env.FEEDBACK_EMAIL_FROM,reply_to:email,subject:"Softplanet website feedback: "+subject+" ["+id+"]",text:["Reference: "+id,"Name: "+name,"Email: "+email,"Subject: "+subject,"",message].join("\n")}),
        signal:AbortSignal.timeout(8000)
      });
      http=notification.status;
      if(http>=300 && http<400) { status="redirect-blocked"; throw new Error(); }
      const payload=await notification.json();
      code=Number(payload.errors?.[0]?.code)||null;
      const result=payload.result;
      messageId=result?.message_id||null;
      if(!notification.ok||!payload.success) status="rejected";
      else if(result?.permanent_bounces?.includes(recipient)) status="bounced";
      else if(result?.suppressed_recipients?.includes(recipient)) status="suppressed";
      else if(result?.delivered?.includes(recipient)) status="delivered";
      else if(result?.queued?.includes(recipient)) status="queued";
    }catch(error){
      if(error.name==="TimeoutError") status="timeout";
    }
    if(!["queued","delivered"].includes(status)) console.error("Feedback email",id,status,http,code);
    try {
      await env.FEEDBACK_DB.prepare("INSERT INTO feedback_notifications (id,status,http_status,error_code,message_id) VALUES (?,?,?,?,?)")
        .bind(id,status,http,code,messageId).run();
    }catch{console.error("Notification tracking unavailable",id);}
    return reply(201,id);
  }catch{return reply(503);}
}
