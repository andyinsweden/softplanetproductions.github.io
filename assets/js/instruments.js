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