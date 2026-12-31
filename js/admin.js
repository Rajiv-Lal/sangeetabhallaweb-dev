/* Blog admin panel. Saves posts as files in this site's GitHub repository.
   The access key is typed in by the user and kept only in this browser. */
var GH_OWNER='Rajiv-Lal';
var GH_REPO=/(^|\.)sangeetabhalla\.net$/.test(location.hostname)?'sangeetabhallaweb':'sangeetabhallaweb-dev';
var GH_BRANCH='main';
var GH_API='https://api.github.com/repos/'+GH_OWNER+'/'+GH_REPO;
var KEY_NAME='blog-admin-key:'+GH_REPO;
var MAX_WIDTH=1600;
var MAX_BYTES=1024*1024;
var IMG_EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
var adminKey='';
var chosenFile=null;
var previewUrl='';
var adminBusy=false;

function byId(id){return document.getElementById(id)}
function escHtml(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
function readKey(){try{return localStorage.getItem(KEY_NAME)||''}catch(e){return ''}}
function saveKey(k){try{if(k)localStorage.setItem(KEY_NAME,k);else localStorage.removeItem(KEY_NAME)}catch(e){}}

async function gh(path,opts){
  opts=opts||{};
  var headers={'Accept':opts.raw?'application/vnd.github.raw+json':'application/vnd.github+json','Authorization':'Bearer '+adminKey,'X-GitHub-Api-Version':'2022-11-28'};
  if(opts.body)headers['Content-Type']='application/json';
  var r=await fetch(GH_API+path,{method:opts.method||'GET',headers:headers,body:opts.body?JSON.stringify(opts.body):undefined,cache:'no-store'});
  if(!r.ok){var err=new Error('GitHub '+r.status);err.status=r.status;throw err}
  return opts.raw?r.text():r.json();
}

function ghMessage(e){
  if(e&&e.status===401)return 'The access key is not valid or has expired.';
  if(e&&(e.status===403||e.status===404))return 'This access key does not have permission to save to the blog.';
  if(e&&e.userMessage)return e.userMessage;
  if(e&&e.status)return 'GitHub could not save this ('+e.status+'). Try again.';
  return 'Network error. Try again.';
}

function toggleAdmin(){
  var panel=byId('admin-panel');
  panel.classList.toggle('open');
  if(panel.classList.contains('open')&&!adminKey){
    var k=readKey();
    if(k)unlock(k);
  }
}

function adminLogin(){
  var k=byId('admin-pass').value.trim();
  if(!k)return;
  unlock(k);
}

async function unlock(k){
  var err=byId('admin-error');
  err.style.display='none';
  adminKey=k;
  try{
    await gh('');
    saveKey(k);
    byId('admin-pass').value='';
    byId('admin-login').style.display='none';
    byId('admin-content').style.display='block';
    loadAdminPosts();
  }catch(e){
    adminKey='';
    if(e.status===401)saveKey('');
    err.textContent=ghMessage(e);
    err.style.display='block';
  }
}

function forgetKey(){
  saveKey('');adminKey='';
  byId('admin-content').style.display='none';
  byId('admin-login').style.display='block';
}

function handleImageUpload(input){
  var file=input.files&&input.files[0];
  if(!file)return;
  var note=byId('img-uploading');
  if(!IMG_EXT[file.type]){
    clearImage();
    note.textContent='Please choose a JPG, PNG, WebP or GIF image.';
    note.style.display='block';
    return;
  }
  note.style.display='none';
  chosenFile=file;
  byId('upload-label').textContent=file.name;
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=URL.createObjectURL(file);
  var p=byId('img-preview');p.src=previewUrl;p.style.display='block';
}

function clearImage(){
  chosenFile=null;
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=''}
  byId('img-preview').style.display='none';
  byId('upload-label').textContent='Click to choose an image';
  var f=document.querySelector('.img-upload-area input[type=file]');if(f)f.value='';
  byId('img-has-text').checked=false;
}

/* Up to 1,600px wide and 1 MB: saved exactly as chosen. Wider: reduced to 1,600px.
   Still over 1 MB: saved as JPEG, unless the image contains text. */
async function prepareImage(file,hasText){
  if(file.type==='image/gif')return {blob:file,ext:'gif'};
  var bmp;
  try{bmp=await createImageBitmap(file)}catch(e){var x=new Error('image');x.userMessage='This image could not be read. Try another file.';throw x}
  if(bmp.width<=MAX_WIDTH&&file.size<=MAX_BYTES)return {blob:file,ext:IMG_EXT[file.type]};
  var scale=Math.min(1,MAX_WIDTH/bmp.width);
  var c=document.createElement('canvas');
  c.width=Math.round(bmp.width*scale);c.height=Math.round(bmp.height*scale);
  var g=c.getContext('2d');
  g.imageSmoothingQuality='high';
  g.drawImage(bmp,0,0,c.width,c.height);
  if(hasText){
    if(scale===1)return {blob:file,ext:IMG_EXT[file.type]};
    return {blob:await toBlob(c,'image/png'),ext:'png'};
  }
  if(scale<1){
    var same=await toBlob(c,file.type,0.92);
    if(same.type===file.type&&same.size<=MAX_BYTES)return {blob:same,ext:IMG_EXT[file.type]};
  }
  var flat=document.createElement('canvas');flat.width=c.width;flat.height=c.height;
  var h=flat.getContext('2d');h.fillStyle='#FFFFFF';h.fillRect(0,0,flat.width,flat.height);h.drawImage(c,0,0);
  var jpg=await toBlob(flat,'image/jpeg',0.92);
  if(jpg.size>MAX_BYTES)jpg=await toBlob(flat,'image/jpeg',0.85);
  return {blob:jpg,ext:'jpg'};
}

function toBlob(canvas,type,q){
  return new Promise(function(res,rej){canvas.toBlob(function(b){b?res(b):rej(new Error('image'))},type,q)});
}

function toBase64(blob){
  return new Promise(function(res,rej){
    var r=new FileReader();
    r.onload=function(){res(String(r.result).split(',')[1])};
    r.onerror=function(){rej(new Error('read'))};
    r.readAsDataURL(blob);
  });
}

function makeSlug(t){
  return t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'')||'post';
}

/* Reads the current list, lets change() edit it, and saves everything as one commit.
   If someone else saved in between, it starts again from the newest version. */
async function commitChange(message,change){
  for(var attempt=0;;attempt++){
    var ref=await gh('/git/ref/heads/'+GH_BRANCH);
    var head=ref.object.sha;
    var commit=await gh('/git/commits/'+head);
    var index=JSON.parse(await gh('/contents/posts/index.json?ref='+head,{raw:true}));
    var entries=change(index);
    entries.push({path:'posts/index.json',mode:'100644',type:'blob',content:JSON.stringify(index,null,1)});
    var tree=await gh('/git/trees',{method:'POST',body:{base_tree:commit.tree.sha,tree:entries}});
    var next=await gh('/git/commits',{method:'POST',body:{message:message,tree:tree.sha,parents:[head]}});
    try{
      await gh('/git/refs/heads/'+GH_BRANCH,{method:'PATCH',body:{sha:next.sha,force:false}});
      return index;
    }catch(e){
      if((e.status===422||e.status===409)&&attempt<3)continue;
      throw e;
    }
  }
}

async function publishPost(){
  if(adminBusy)return;
  var status=byId('admin-status');
  var title=byId('new-title').value.trim();
  var body=byId('new-body').value.trim();
  if(!title||!body){status.textContent='Please add a title and body.';return}
  status.textContent='';
  var tags=byId('new-tags').value.split(',').map(function(t){return t.trim().toLowerCase()}).filter(Boolean);
  var excerpt=body.replace(/\n\n/g,' ').slice(0,160)+'...';
  var btn=byId('publish-btn');btn.disabled=true;btn.textContent='Publishing...';adminBusy=true;
  try{
    var photo=null;
    if(chosenFile){
      var img=await prepareImage(chosenFile,byId('img-has-text').checked);
      var blob=await gh('/git/blobs',{method:'POST',body:{content:await toBase64(img.blob),encoding:'base64'}});
      photo={sha:blob.sha,name:'photo.'+img.ext};
    }
    var created=new Date().toISOString();
    var index=await commitChange('Add blog post: '+title,function(ix){
      var id=ix.nextId;ix.nextId=id+1;
      var folder=String(id).padStart(4,'0')+'-'+makeSlug(title);
      ix.posts.unshift({id:id,title:title,excerpt:excerpt,tags:tags,created_at:created,folder:folder,image:photo?photo.name:''});
      var entries=[{path:'posts/'+folder+'/post.md',mode:'100644',type:'blob',content:body}];
      if(photo)entries.push({path:'posts/'+folder+'/'+photo.name,mode:'100644',type:'blob',sha:photo.sha});
      return entries;
    });
    ['new-title','new-body','new-tags'].forEach(function(id){byId(id).value=''});
    byId('char-count').textContent='0 characters';
    clearImage();
    var msg=byId('saved-msg');msg.classList.add('show');setTimeout(function(){msg.classList.remove('show')},8000);
    renderAdminPosts(index.posts);
  }catch(e){status.textContent=ghMessage(e)}
  adminBusy=false;btn.disabled=false;btn.textContent='Publish Post';
}

function renderAdminPosts(posts){
  byId('pub-count').textContent=posts.length;
  var mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  byId('admin-post-list').innerHTML=posts.length?posts.map(function(p){
    var d=new Date(p.created_at);
    return '<div class="admin-post-item"><div><div class="admin-post-name">'+escHtml(p.title)+'</div><div class="admin-post-date">'+d.getDate()+' '+mo[d.getMonth()]+' '+d.getFullYear()+'</div></div><button class="delete-btn" onclick="deletePost('+Number(p.id)+')">Remove</button></div>';
  }).join(''):'<div style="font-size:13px;color:#9A8C7E">No posts yet.</div>';
}

async function loadAdminPosts(){
  try{
    var index=JSON.parse(await gh('/contents/posts/index.json?ref='+GH_BRANCH,{raw:true}));
    renderAdminPosts(index.posts);
  }catch(e){byId('admin-post-list').innerHTML='<div style="font-size:13px;color:#C17B5A">Could not load.</div>'}
}

async function deletePost(id){
  if(adminBusy)return;
  if(!confirm('Delete this post? This cannot be undone.'))return;
  adminBusy=true;
  try{
    var index=await commitChange('Remove blog post '+id,function(ix){
      var p=ix.posts.find(function(x){return x.id===id});
      if(!p)return [];
      ix.posts=ix.posts.filter(function(x){return x.id!==id});
      var gone=[{path:'posts/'+p.folder+'/post.md',mode:'100644',type:'blob',sha:null}];
      if(p.image)gone.push({path:'posts/'+p.folder+'/'+p.image,mode:'100644',type:'blob',sha:null});
      return gone;
    });
    renderAdminPosts(index.posts);
  }catch(e){alert('Could not delete. '+ghMessage(e))}
  adminBusy=false;
}
