const subjects = new Set(["piano","scores","theatre","sibelius","feedback","other"]);
function reply(status,title,detail,ref=""){
  const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>'+title+'</title><style>body{color-scheme:dark;background:#161616;color:#eee;font:1rem/1.6 system-ui,sans-serif;margin:0;padding:2rem}main{max-width:38rem;margin:10vh auto}a{color:#ffb45c}h1{font-weight:500}</style><main><h1>'+title+'</h1><p>'+detail+'</p>'+(ref?'<p>Reference: '+ref+'</p>':'')+'<p><a href="/contact/">Return to contact page</a> · <a href="mailto:info@softplanetproductions.co.uk">Email us</a></p></main></html>';
  return new Response(html,{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
}
export async function onRequestPost({request,env}){
  const origin=request.headers.get("Origin");
  if(origin!==new URL(request.url).origin)return reply(403,"Request rejected","Please submit the form from our website.");
  if(!env.FEEDBACK_DB||!env.TURNSTILE_SECRET||!env.FEEDBACK_EMAIL_TOKEN||!env.CLOUDFLARE_ACCOUNT_ID||!env.FEEDBACK_EMAIL_FROM)return reply(503,"Form temporarily unavailable","Please email us directly.");
  if(!(request.headers.get("content-type")||"").startsWith("application/x-www-form-urlencoded"))return reply(415,"Unsupported request","Please use the website form.");
  const limit=24000;
  if(Number(request.headers.get("content-length"))>limit)return reply(413,"Message too large","Please shorten your message.");
  if(!request.body)return reply(400,"Empty request","Please complete the form.");
  const reader=request.body.getReader();
  let length=0,raw="";
  const decoder=new TextDecoder();
  try{
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();return reply(413,"Message too large","Please shorten your message.");}raw+=decoder.decode(value,{stream:true});}
    raw+=decoder.decode();
  }catch{return reply(400,"Invalid request","Please try again.");}
  const fields=new URLSearchParams(raw);
  if(fields.get("website"))return reply(400,"Request rejected","Please use the contact form.");
  const name=(fields.get("name")||"").trim(),email=(fields.get("email")||"").trim(),subject=fields.get("subject")||"",message=(fields.get("message")||"").trim(),token=fields.get("cf-turnstile-response")||"";
  if(!name||name.length>100||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!subjects.has(subject)||message.length<5||message.length>3000||!token||token.length>2048)return reply(400,"Please check your details","Return to the form, complete all fields and finish the security check.");
  try{
    const verify=new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token});
    const result=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:verify,signal:AbortSignal.timeout(8000)});
    if(!result.ok)throw new Error("Verification unavailable");
    const v=await result.json();
    if(!v.success||v.hostname!==new URL(request.url).hostname||v.action!=="feedback")return reply(403,"Security check unsuccessful","Please return to the form and try again.");
    const id=crypto.randomUUID();
    // Atomic admission: at most 3 messages per email per hour and 100 total per UTC day.
    const now=new Date();
    const hourAgo=new Date(now.getTime()-3600000).toISOString();
    const dayStart=now.toISOString().slice(0,10)+"T00:00:00.000Z";
    const stored=await env.FEEDBACK_DB.prepare("INSERT INTO feedback (id, created_at, name, email, subject, message) SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM feedback WHERE created_at >= ? AND lower(email)=lower(?)) < 3 AND (SELECT COUNT(*) FROM feedback WHERE created_at >= ?) < 100").bind(id,now.toISOString(),name,email,subject,message,hourAgo,email,dayStart).run();
    if(!stored.success)throw new Error("Storage unavailable");
    if(stored.meta.changes!==1)return reply(429,"Too many messages","Please try again later or email us directly.");
    // Store first: notification failure must never lose a valid enquiry.
    try {
      if(!env.FEEDBACK_EMAIL_TOKEN||!env.CLOUDFLARE_ACCOUNT_ID||!env.FEEDBACK_EMAIL_FROM)throw new Error("Email configuration missing");
      const recipient="info@montgomerygroup.se";
      const notification=await fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+"/email/sending/send",{
        method:"POST",
        headers:{"Authorization":"Bearer "+env.FEEDBACK_EMAIL_TOKEN,"Content-Type":"application/json"},
        body:JSON.stringify({to:recipient,from:env.FEEDBACK_EMAIL_FROM,reply_to:email,subject:"Softplanet website feedback: "+subject,text:["Reference: "+id,"Name: "+name,"Email: "+email,"Subject: "+subject,"",message].join("\n")}),
        signal:AbortSignal.timeout(8000)
      });
      const result=await notification.json();
      if(!notification.ok||!result.success||![...(result.result?.delivered||[]),...(result.result?.queued||[])].includes(recipient))throw new Error("Notification not accepted");
    }catch{
      // Do not log personal information or credentials.
      console.error("Feedback notification not confirmed",id);
    }
    return reply(201,"Thank you for your message","Your message has been received.",id);
  }catch{return reply(503,"Form temporarily unavailable","Your submission could not be confirmed. Please try again or email us directly.");}
}
