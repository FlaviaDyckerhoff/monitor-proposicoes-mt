'use strict';
const fs=require('fs'),path=require('path'),Module=require('module');
const root=fs.realpathSync(process.env.RECOVERY_DIR||process.cwd());
function writePath(p){
 if(typeof p==='number')return; // descriptors opened under the guarded open APIs
 if(p instanceof URL)p=require('url').fileURLToPath(p);
 const full=path.resolve(String(p));
 if(full!==root&&!full.startsWith(root+path.sep))throw new Error('RECOVERY_BLOCKED_FILESYSTEM_WRITE');
 if(full===root)return;
 let parent=path.dirname(full);
 while(!fs.existsSync(parent)&&parent!==path.dirname(parent))parent=path.dirname(parent);
 const real=fs.realpathSync(parent);
 if(real!==root&&!real.startsWith(root+path.sep))throw new Error('RECOVERY_BLOCKED_SYMLINK_WRITE');
}
for(const name of ['writeFileSync','appendFileSync','mkdirSync','unlinkSync','rmSync','rmdirSync','truncateSync','writeFile','appendFile','mkdir','unlink','rm','rmdir','truncate','createWriteStream']){
 if(!fs[name])continue;const orig=fs[name];fs[name]=function(p,...args){writePath(p);return orig.call(this,p,...args)};
}
for(const name of ['renameSync','copyFileSync','rename','copyFile']){
 const orig=fs[name];fs[name]=function(a,b,...args){writePath(a);writePath(b);return orig.call(this,a,b,...args)};
}
for(const name of ['openSync','open']){
 const orig=fs[name];fs[name]=function(p,flags,...args){if(typeof flags==='number'?flags!==0:/[wa+]/.test(flags||''))writePath(p);return orig.call(this,p,flags,...args)};
}
for(const name of ['writeFile','appendFile','mkdir','unlink','rm','rmdir','truncate','rename','copyFile','open']){
 const orig=fs.promises[name];if(!orig)continue;
 fs.promises[name]=async function(p,...args){if(name!=='open'||/[wa+]/.test(args[0]||''))writePath(p);if(['rename','copyFile'].includes(name))writePath(args[0]);return orig.call(this,p,...args)};
}
function permit(value,method='GET'){
 const u=new URL(typeof value==='string'?value:value.url||String(value));
 const h=u.hostname.toLowerCase();method=String(method).toUpperCase();
 if(h==='localhost'||h==='::1'||/^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\./.test(h))throw new Error('RECOVERY_BLOCKED_LOCAL_SERVICE');
 if(/(?:gmail|googleapis|script\.google|sendgrid|mailgun|smtp|telegram)/i.test(h))throw new Error('RECOVERY_BLOCKED_DELIVERY_HOST');
 if(['25','465','587'].includes(u.port))throw new Error('RECOVERY_BLOCKED_MAIL_PORT');
 if(!['GET','HEAD'].includes(method)&&!/(?:\.leg\.br|\.gov\.br)$/.test(h))throw new Error('RECOVERY_BLOCKED_REMOTE_WRITE');
 return u;
}
const fetchOriginal=global.fetch;
global.fetch=function(url,opts={}){permit(url,opts.method||url?.method||'GET');return fetchOriginal.call(this,url,opts)};
for(const mod of ['http','https']){
 const target=require(mod);
 for(const op of ['request','get']){
  const orig=target[op];target[op]=function(input,...args){
   const options=(input&&typeof input==='object'&&!(input instanceof URL))?input:(args[0]&&typeof args[0]==='object'?args[0]:{});
   const url=typeof input==='string'||input instanceof URL?String(input):`${input.protocol||mod+':'}//${input.hostname||input.host}${input.port?':'+input.port:''}${input.path||'/'}`;
   permit(url,options.method||'GET');return orig.call(this,input,...args);
  };
 }
}
const cp=require('child_process');
function command(file,args){
 if(!/(?:^|\/)curl$/.test(file))throw new Error('RECOVERY_BLOCKED_CHILD_COMMAND');
 if(!Array.isArray(args)||args.some(a=>/^--(?:data|upload|request)|^-X$|^-d$|^-T$|^--config$|^-K$/.test(a)))throw new Error('RECOVERY_BLOCKED_CURL_WRITE');
 const urls=args.filter(a=>/^https?:\/\//.test(a));if(!urls.length)throw new Error('RECOVERY_NO_READ_URL');urls.forEach(u=>permit(u));
 if(args.some(a=>a==='-o'||a==='--output'))throw new Error('RECOVERY_BLOCKED_CURL_FILE');
}
for(const name of ['execFile','execFileSync','spawn','spawnSync']){
 const orig=cp[name];cp[name]=function(file,args,...rest){command(file,args);return orig.call(this,file,args,...rest)};
}
for(const name of ['exec','execSync'])cp[name]=()=>{throw new Error('RECOVERY_BLOCKED_SHELL')};
const load=Module._load;Module._load=function(name,...rest){
 if(name==='nodemailer')return {createTransport(){return {async sendMail(){throw new Error('RECOVERY_BLOCKED_EMAIL_TRANSPORT')}}}};
 return load.call(this,name,...rest);
};
module.exports={permit,writePath};
