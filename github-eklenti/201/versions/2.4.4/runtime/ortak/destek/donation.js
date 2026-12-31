/* Local support QR only. No payment, tracking or network requests on the TV. */
(function (root) {
 'use strict';
 var heldOK=false;
 function t(a,b){return root.FilmI18n&&root.FilmI18n.language()==='en'?b:a;}
 function node(tag,cls,value){var n=document.createElement(tag);n.className=cls||'';if(value!==undefined)n.textContent=value;return n;}
 function title(){return t('Beğendiysen Destek ol','Like it? Support us');}
 function block(compact){
  var box=node('section',compact?'fm-donation fm-donation-exit':'fm-donation');
  box.appendChild(node('h2','fm-donation-title',title()));
  var img=node('img','fm-donation-qr');img.src=root.FilmSupportQR;img.alt=t('Film Merkezi destek QR kodu','Film Merkezi support QR code');img.width=224;img.height=224;box.appendChild(img);
  box.appendChild(node('p','fm-donation-address','buymeacoffee.com/destekfilmmerkezi'));
  if(compact)box.appendChild(node('p','fm-donation-help',t('Film Merkezi’ne destek olmak için telefonunuzla okutun.','Scan with your phone to support Film Merkezi.')));
  return box;
 }
 function open(a,key){
  if(!a||!root.FilmSupportQR)return;
  if(a.panel&&a.panel.kind==='donation')return;
  var parent=a.panel;
  heldOK=!!(a.okHeld||a.app.input&&a.app.input.held[13]);
  a.panel={kind:'donation',returnKey:key||'catalog-support',supportParent:parent,supportReturnKey:key};a.renderPanel();
 }
 function draw(a,box){
  box.classList.add('fm-donation-dialog');box.appendChild(block(false));
  var back=node('button','quiet-button',t('Geri','Back'));back.type='button';back.setAttribute('data-focus','panel-cancel');back.onclick=function(){a.closePanel(true);};box.appendChild(back);a.focus('panel-cancel');
 }
 function player(dialog,content){
  var card=document.getElementById('dialog-card'),old=card&&card.querySelector('.fm-donation-exit');if(old)old.parentNode.removeChild(old);
  if(card&&dialog&&dialog.kind==='exit'&&content&&!content.isLive&&content.catalogSection!=='live')card.insertBefore(block(true),card.firstChild);
 }
 function attach(app){
  var b=document.getElementById('catalog-support');if(!b)return;
  function label(){b.textContent=t('Destek Ol','Support');b.setAttribute('aria-label',b.textContent);}
  label();if(root.FilmI18n)root.FilmI18n.onChange(label);
  b.onclick=function(){open(app.catalog,'catalog-support');};
  document.addEventListener('keydown',function(e){
   var code=e.keyCode||e.which;
   function handled(){e.preventDefault();e.stopImmediatePropagation();}
   if(code===13&&heldOK){handled();return;}
   if(app.catalog.panel&&app.catalog.panel.kind==='donation'){
    if(code===27||code===10009){app.catalog.closePanel(true);handled();return;}
    if(code===13){heldOK=true;app.catalog.closePanel(true);handled();return;}
    if([37,38,39,40,9].indexOf(code)>=0){app.catalog.focus('panel-cancel');handled();return;}
   }
   if(app.catalog.panel||app.catalog.editing||app.controller.content&&!(app.liveUI&&app.liveUI.preview&&!app.liveUI.fullscreen))return;
   var active=document.activeElement,key=active&&active.getAttribute('data-focus'),target;
   if(key==='catalog-tools'&&code===37)target='catalog-support';
   else if(key==='catalog-support'){
    if(code===13){if(e.repeat||app.catalog.okHeld){handled();return;}open(app.catalog,'catalog-support');heldOK=true;handled();return;}
    target=code===39?'catalog-tools':code===37?(app.catalog.findFocus('search-recent')&&document.getElementById('search-recent').getClientRects().length?'search-recent':'nav-live'):code===40?'site-change':null;
   }
   if(target){app.catalog.focus(target);e.preventDefault();e.stopImmediatePropagation();}
  },true);
  document.addEventListener('keyup',function(e){if(e.keyCode===13)heldOK=false;},true);
  root.addEventListener('blur',function(){heldOK=false;});
 }
 root.FilmSupport={title:title,block:block,open:open,draw:draw,player:player,attach:attach};
})(window);
