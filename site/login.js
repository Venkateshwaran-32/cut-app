document.getElementById('f').addEventListener('submit',async e=>{
  e.preventDefault();const b=document.getElementById('go'),err=document.getElementById('err');b.disabled=true;err.textContent='';
  try{const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:document.getElementById('pw').value})});
    if(r.ok){location.href='/';return;} err.textContent=r.status===401?'Wrong password.':'Something went wrong. Try again.';}
  catch(_){err.textContent='Network error. Try again.';}
  b.disabled=false;});
