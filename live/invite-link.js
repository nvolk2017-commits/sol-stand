// Personal invitation page: hand the token from the URL fragment to the app.
const open=document.getElementById('invite-open');
if(open){
  if(/^#\/invite\/[A-Za-z0-9_-]{43}$/.test(location.hash))open.href=`/app.html${location.hash}`;
  else{open.hidden=true;document.getElementById('invite-missing').hidden=false;}
}
