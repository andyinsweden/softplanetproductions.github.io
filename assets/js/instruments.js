document.querySelectorAll('.sp-gear').forEach(root=>{
  const modal=root.querySelector('dialog');
  if(!modal.showModal)return;
  const image=modal.querySelector('img'), links=Array.from(root.querySelectorAll('[data-photo]'));
  let current=0;
  function show(n){
    current=(n+links.length)%links.length;
    const link=links[current];
    image.alt=link.getAttribute('aria-label');
    image.referrerPolicy='no-referrer';
    image.src=link.href;
    modal.querySelector('output').textContent=image.alt;
  }
  links.forEach((link,i)=>link.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();show(i);modal.showModal();
  }));
  const [close,prev,next]=modal.querySelectorAll('button');
  close.onclick=()=>modal.close();
  prev.onclick=()=>show(current-1);
  next.onclick=()=>show(current+1);
  modal.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight')next.click();
    if(e.key==='ArrowLeft')prev.click();
  });
});
document.querySelectorAll('.sp-score').forEach(panel=>{
 const form=panel.querySelector('form'), out=panel.querySelector('output');
 const initial=out.textContent,groups=[...form.querySelectorAll('[role=radiogroup]')];
 function update(){
  let total=0,count=0;
  groups.forEach(group=>{
   const value=Number(group.querySelector(':checked')?.value||0);
   if(value){total+=value;count++}
   group.querySelectorAll('label span').forEach((star,i)=>star.textContent=i<value?'★':'☆');
  });
  out.textContent=initial.replace('—',count===groups.length?(total/count).toFixed(1):'—')+(count&&count<groups.length?' ('+count+'/'+groups.length+')':'');
 }
 form.addEventListener('change',update);
 form.addEventListener('reset',()=>requestAnimationFrame(update));
 form.addEventListener('submit',e=>e.preventDefault());
 panel.hidden=false;update();
});