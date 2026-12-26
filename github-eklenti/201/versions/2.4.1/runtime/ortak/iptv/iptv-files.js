/* Browse storage roots explicitly; never silently skip USB or oversized playlists. */
(function(root){
 'use strict';
 function t(a,b){return root.FilmI18n&&root.FilmI18n.language()==='en'?b:a;}
 function open(ui){
  var box=ui.overlay(t('Dosyadan liste ekle','Add playlist from file'),'iptv-device-files'),dialog=ui.dialog,fs=root.tizen&&root.tizen.filesystem,roots=[],seen={},epoch=0;
  function active(){return ui.dialog===dialog&&dialog.contains(box);}
  function node(tag,text){var n=document.createElement(tag);n.textContent=text||'';box.appendChild(n);return n;}
  function button(text,key,fn,disabled){var b=node('button',text);b.setAttribute('data-focus',key);b.onclick=fn;b.disabled=!!disabled;return b;}
  function focus(key){var b=box.querySelector('[data-focus="'+key+'"]');if(b){b.focus();b.scrollIntoView(false);}}
  function heading(text){epoch++;box.textContent='';node('h2',text);}
  function error(text){if(!active())return;var n=box.querySelector('.iptv-error')||node('p');n.className='iptv-error';n.textContent=text;}
  function add(label,title){if(!label||seen[label])return;seen[label]=true;roots.push({label:label,title:title||label});}
  function showRoots(message){if(!active())return;heading(t('Depolama seçin','Choose storage'));if(message)node('p',message);roots.forEach(function(r,i){button(r.title,'iptv-folder-'+i,function(){resolve(r);});});button(t('Geri','Back'),'iptv-back',function(){ui.settings('lists');});focus(roots.length?'iptv-folder-0':'iptv-back');}
  function resolve(r){if(!active())return;heading(t('Klasör okunuyor…','Reading folder…'));button(t('Geri','Back'),'iptv-back',function(){showRoots();});try{fs.resolve(r.label,function(d){showFolder(d,[],r.title,0);},function(){showRoots(t('Bu depolama okunamadı. USB bağlantısını ve dosya erişimini kontrol edin.','This storage could not be read. Check the USB connection and file access.'));},'r');}catch(e){showRoots(t('Bu TV depolamaya erişemedi.','This TV could not access storage.'));}}
  function showFolder(dir,parents,title,start){
   if(!active())return;heading(title);node('p',t('Klasöre girin veya M3U/M3U8 dosyasını seçin.','Open a folder or select an M3U/M3U8 file.'));var request=epoch;
   try{dir.listFiles(function(files){if(!active()||request!==epoch)return;var rows=files.filter(function(f){return f.isDirectory||/\.m3u8?$/i.test(f.name);}).sort(function(a,b){return Number(b.isDirectory)-Number(a.isDirectory)||String(a.name).localeCompare(String(b.name));});
    rows.slice(start,start+40).forEach(function(f,i){var large=!f.isDirectory&&Number(f.fileSize)>root.FilmIPTV.maxText;button((f.isDirectory?'▸ ':'')+f.name+(large?t(' — 10 MiB sınırını aşıyor',' — exceeds 10 MiB limit'):''),'iptv-local-'+i,function(){if(f.isDirectory){showFolder(f,parents.concat([dir]),title+'/'+f.name,0);return;}error(t('Liste okunuyor…','Reading playlist…'));try{f.readAsText(function(text){if(active())ui.importLocal(f.name,text);},function(){error(t('Dosya okunamadı. USB çıkarılmış veya dosyaya erişim engellenmiş olabilir.','Could not read the file. USB may be disconnected or access denied.'));},'UTF-8');}catch(e){error(t('Dosya okunamadı.','Could not read file.'));}},large);});
    if(!rows.length)node('p',t('Bu klasörde M3U/M3U8 dosyası veya alt klasör yok.','This folder has no M3U/M3U8 files or subfolders.'));
    if(start)button(t('Önceki sayfa','Previous page'),'iptv-files-prev',function(){showFolder(dir,parents,title,Math.max(0,start-40));});if(start+40<rows.length)button(t('Sonraki sayfa','Next page'),'iptv-files-next',function(){showFolder(dir,parents,title,start+40);});
    button(t('Üst klasör','Parent folder'),'iptv-back',function(){if(parents.length)showFolder(parents[parents.length-1],parents.slice(0,-1),title.split('/').slice(0,-1).join('/'),0);else showRoots();});var first=-1;rows.slice(start,start+40).some(function(f,i){if(f.isDirectory||!(Number(f.fileSize)>root.FilmIPTV.maxText)){first=i;return true;}return false;});focus(first>=0?'iptv-local-'+first:'iptv-back');
   },function(){if(!active())return;error(t('Klasör okunamadı. USB bağlantısını kontrol edin.','Could not read folder. Check the USB connection.'));button(t('Depolamalara dön','Back to storage'),'iptv-back',function(){showRoots();});focus('iptv-back');});}catch(e){showRoots(t('Klasör okunamadı.','Could not read folder.'));}
  }
  if(!fs){showRoots(t('Bu TV dosya erişimi sunmuyor. Liste adresiyle ekleyebilirsiniz.','File access is unavailable on this TV. You can add a playlist URL.'));return;}
  heading(t('Depolamalar aranıyor…','Finding storage…'));button(t('Geri','Back'),'iptv-back',function(){ui.settings('lists');});focus('iptv-back');
  function fallback(){add('downloads',t('TV — İndirilenler','TV — Downloads'));add('documents',t('TV — Belgeler','TV — Documents'));showRoots();}
  if(typeof fs.listStorages==='function')try{fs.listStorages(function(items){if(!active())return;items.forEach(function(s){if(s.state&&s.state!=='MOUNTED')return;add(s.label,(s.type==='EXTERNAL'?'USB — ':'TV — ')+s.label);});fallback();},fallback);}catch(e){fallback();}else fallback();
 }
 root.FilmIPTVFiles={open:open};
})(window);
