import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createRequire} from 'node:module';
const nodeRequire=createRequire(import.meta.url);
const setup=new JSDOM('<body></body>',{pretendToBeVisual:true});globalThis.window=setup.window;globalThis.document=setup.window.document;
const {Native,TFile,Platform,AnnotationView,FileView,MarkdownView,WorkspaceLeaf,VideoView,MarkdownRenderer,SnapshotHost,ReadingCopyModal,scanIntroduction,chosenPages,scanStanding,Notice}=await import('./.generated/plugin-boundary.mjs');
setup.window.close();
function host(){
 const dom=new JSDOM('<body></body>',{pretendToBeVisual:true});globalThis.window=dom.window;globalThis.document=dom.window.document;
 const files=new Map(),metadata=new Map(),contents=new Map(),binaries=new Map(),opened=[],events=new Map();
 const add=(path,text='',frontmatter={})=>{const file=new TFile(path);files.set(path,file);contents.set(path,text);metadata.set(path,{frontmatter});return file;};
 const app={vault:{configDir:'.obsidian',getAbstractFileByPath:path=>files.get(path)||null,getMarkdownFiles:()=>[...files.values()].filter(file=>file.extension==='md'),read:async file=>contents.get(file.path),readBinary:async file=>binaries.get(file.path)||new TextEncoder().encode(contents.get(file.path)||'').buffer,on:(name,fn)=>{events.set('vault:'+name,fn);return {};},adapter:{exists:async path=>files.has(path),read:async path=>contents.get(path),write:async(path,raw)=>{add(path,raw);}},createFolder:async path=>{files.set(path,{path});},createBinary:async(path,bytes)=>{const file=add(path);file.stat.size=bytes.byteLength;binaries.set(path,bytes.slice(0));return file;}},metadataCache:{getFileCache:file=>metadata.get(file.path),getFirstLinkpathDest:(path)=>files.get(path)||files.get(path+'.md')||null,on:(name,fn)=>{events.set('metadata:'+name,fn);return {};}},workspace:{containerEl:dom.window.document.body,on:(name,fn)=>{events.set(name,fn);return {};},onLayoutReady(fn){fn();},getLeavesOfType:type=>type==='annotator-sidebar'?[{}]:[],getLeaf:destination=>({openFile:async file=>opened.push({file,destination})}),revealLeaf:async()=>{},rightSplit:{expand(){}},iterateAllLeaves(){},getMostRecentLeaf:()=>null,openLinkText:async(...args)=>opened.push({link:args}),getActiveFile:()=>null},plugins:{getPlugin:()=>null}};
 const plugin=new Native(app);plugin.desktopFileSystem=()=>nodeRequire('fs').promises;plugin.sourceApproval=async()=>'yes';
 return {plugin,app,dom,files,metadata,contents,binaries,opened,add,events,dispose(){for(const fn of plugin.cleanups.reverse())fn();dom.window.close();delete globalThis.__annotatorTestRequest;delete globalThis.__annotatorTestPdfJs;}};
}
test('focusing the annotation sidebar does not replace the control receiving its first pointer click',async()=>{
 const h=host();try{
  await h.plugin.onload();const root=h.dom.window.document.createElement('div'),quote=h.dom.window.document.createElement('blockquote');root.append(quote);h.dom.window.document.body.append(root);quote.tabIndex=0;quote.textContent='Go to this passage';let navigated=0,refreshed=0,bound=0,hidden=0;quote.onclick=()=>navigated++;
  const source={},video={},sidebar=Object.create(AnnotationView.prototype);h.plugin.lastSource=source;h.plugin.lastVideo=video;h.plugin.currentFile='Copy.md';h.plugin.selectionActions={hide(){hidden++;},dispose(){}};
  h.plugin.refresh=()=>{refreshed++;root.replaceChildren();};h.plugin.bindSources=()=>bound++;
  quote.addEventListener('pointerdown',()=>h.events.get('active-leaf-change')({view:sidebar}));quote.dispatchEvent(new h.dom.window.Event('pointerdown',{bubbles:true}));
  assert.equal(quote.isConnected,true,'pane focus must not remove the pressed target before click');quote.click();assert.equal(navigated,1);assert.equal(refreshed,0);assert.equal(bound,0);assert.equal(hidden,1);assert.equal(h.plugin.lastSource,source);assert.equal(h.plugin.lastVideo,video);assert.equal(h.plugin.currentFile,'Copy.md');
  h.plugin.refresh();assert.equal(refreshed,1,'real model refreshes remain available');
 }finally{h.dispose();}
});
test('preference writes retain opaque data while serializing updates',async()=>{
 const h=host();try{h.plugin.data={opaque:{keep:true},reader:{fontSize:125,readingMode:'pagination'},associations:{'paper.pdf':'Note.md'}};await h.plugin.onload();
 assert.equal(h.plugin.reader.fontSize,125);h.plugin.customDefaultPath='Sources/';await Promise.all([h.plugin.savePreferences(),h.plugin.setReader({readingMode:'scroll',fontSize:150,theme:'sepia'})]);
 assert.deepEqual(h.plugin.data.opaque,{keep:true});assert.deepEqual(h.plugin.data.associations,{'paper.pdf':'Note.md'});assert.equal(h.plugin.data.reader.fontSize,150);
 }finally{h.dispose();}
});
test('remote PDF target downloads once, preserves its note, and reconnects after cache rename',async()=>{
 const h=host();try{const url='https://example.org/document.pdf',note=h.add('Remote.md','Original annotation note',{ 'annotation-target':url });let requests=0;
 globalThis.__annotatorTestRequest=async()=>{requests++;return {status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer};};await h.plugin.onload();
 assert.equal(h.plugin.targetKey(note),'remote:'+url);await h.plugin.openNoteTarget(note);assert.equal(requests,1);assert.equal(h.contents.get(note.path),'Original annotation note');const file=h.opened[0].file;assert.ok(file.path.startsWith('Annotator sources/'));assert.equal(h.plugin.targetKey(note),file.path);await h.plugin.openNoteTarget(note);assert.equal(requests,1);
 const oldPath=file.path;h.files.delete(oldPath);file.path='Renamed.pdf';h.files.set(file.path,file);h.events.get('vault:rename')(file,oldPath);await h.plugin.persistQueue;assert.equal(h.plugin.targetKey(note),file.path);assert.equal(h.plugin.data.remoteSources[url],file.path);
 }finally{h.dispose();}
});
test('offline website copies can reuse an existing annotation note without migrating its source URI',async()=>{
 const h=host();try{const url='https://example.org/article',note=h.add('Website.md','Original prose',{ 'annotation-target':url });const copy=h.add('Article.md','Saved article',{'annotator-snapshot':1,source:url,'annotator-archive':'Article.source.json'});await h.plugin.onload();assert.equal(h.plugin.noteMatchesSource(note,copy.path),true);await h.plugin.loadNote(copy.path);assert.equal(h.plugin.notes.get(copy.path).note,note);
 Platform.isMobile=true;await h.plugin.openNoteTarget(note);assert.equal(h.opened[0].file,copy);assert.equal(h.contents.get(note.path),'Original prose');assert.equal(h.plugin.data.associations[copy.path],note.path);
 }finally{Platform.isMobile=false;h.dispose();}
});

test('reading-copy archive reload clears stale highlights and retains validation errors until recovery',async()=>{
 const h=host();let adapter;try{
  const {makeSnapshot}=await import('./.generated/readers/web-snapshot.js'),url='https://example.org/article';
  const html='<title>Article</title><article><p>A <strong>linked</strong> <a href="/more">passage</a>.</p><pre><code>first()\nsecond()</code></pre></article>';
  const result=await makeSnapshot(html,url,h.dom.window.document),raw=result.markdown,copy=h.add('Copy.md',raw),archive=h.add('Copy.source.json',JSON.stringify(result.archive));
  const content=h.dom.window.document.createElement('div');content.innerHTML='<div class="markdown-preview-section"><p>A <strong>linked</strong> <a href="/more">passage</a>.</p><pre><code>first()\nsecond()</code></pre></div>';h.dom.window.document.body.append(content);
  const rows=[{id:'link',uri:url,text:'Link comment',tags:[],target:[{source:url,selector:[{type:'TextQuoteSelector',exact:'linked passage'}]}]},{id:'code',uri:url,text:'Code comment',tags:[],target:[{source:url,selector:[{type:'TextQuoteSelector',exact:'first()\nsecond()'}]}]}];
  let notify,refreshes=0;const next=()=>new Promise(resolve=>notify=resolve),first=next();
  const view={app:h.app,file:copy,contentEl:content,getViewData:()=>raw,getMode:()=> 'source'};
  adapter=new SnapshotHost(view,archive.path,{capture(){},open(){},changed(){notify?.();}},()=>refreshes++);adapter.setAnnotations(rows);await first;
  assert.equal(adapter.status('link'),'Highlight restored');assert.equal(adapter.status('code'),'Highlight restored');assert.deepEqual(adapter.readingRanges().map(item=>item.range.toString()),['linked passage','first()\nsecond()']);assert.ok(adapter.editorRanges(raw).length>0);
  for(const failure of ['hash','missing','read']){
   if(failure==='hash')h.contents.set(archive.path,JSON.stringify({...result.archive,html:html+'changed'}));
   if(failure==='missing')h.files.delete(archive.path);
   const read=h.app.vault.read;if(failure==='read')h.app.vault.read=async()=>{throw Error('Archive read failed');};
   const failed=next(),before=refreshes;adapter.sourceChanged(archive.path);
   assert.deepEqual(adapter.editorRanges(raw),[]);assert.deepEqual(adapter.readingRanges(),[]);assert.ok(refreshes>before);await failed;
   const expected=failure==='hash'?/failed validation/:failure==='missing'?/missing/:/Archive read failed/;
   assert.match(adapter.status('link'),expected);adapter.setAnnotations([...rows]);assert.match(adapter.status('link'),expected);assert.deepEqual(adapter.editorRanges(raw),[]);assert.throws(()=>adapter.identity(),/Wait/);
   h.app.vault.read=read;h.files.set(archive.path,archive);h.contents.set(archive.path,JSON.stringify(result.archive));const recovered=next();adapter.sourceChanged(archive.path);await recovered;
   assert.equal(adapter.status('link'),'Highlight restored');assert.equal(adapter.status('code'),'Highlight restored');assert.deepEqual(adapter.readingRanges().map(item=>item.range.toString()),['linked passage','first()\nsecond()']);
  }
  assert.equal(h.contents.get(copy.path),raw);assert.equal(h.contents.get(archive.path),JSON.stringify(result.archive));
 }finally{adapter?.dispose();h.dispose();}
});

test('reading-copy navigation asks the host to reveal the source line before locating a folded passage',async()=>{
 const h=host();let adapter;try{
  const {makeSnapshot}=await import('./.generated/readers/web-snapshot.js'),url='https://example.org/article',result=await makeSnapshot('<article><h2>Folded</h2><p>Code passage.</p><h2>Other</h2></article>',url,h.dom.window.document),raw='---\nannotator-snapshot: 1\n---\n\n'+result.markdown;
  const copy=h.add('Copy.md',raw),archive=h.add('Copy.source.json',JSON.stringify(result.archive)),content=h.dom.window.document.createElement('div');content.innerHTML='<div class="markdown-preview-section"><h2>Folded</h2><h2 data-other-folded="true">Other</h2></div>';h.dom.window.document.body.append(content);h.dom.window.Range.prototype.getClientRects=()=>[];
  const row={id:'folded',uri:url,text:'Comment',tags:[],target:[{source:url,selector:[{type:'TextQuoteSelector',exact:'Code passage.'}]}]},requests=[];let scrolled=0,opened=0,loaded;const ready=new Promise(resolve=>loaded=resolve);
  const view={app:h.app,file:copy,contentEl:content,getViewData:()=>raw,getMode:()=> 'preview',setEphemeralState(state){requests.push(state);const paragraph=h.dom.window.document.createElement('p');paragraph.textContent='Code passage.';paragraph.scrollIntoView=()=>scrolled++;content.querySelector('h2').after(paragraph);}};
  adapter=new SnapshotHost(view,archive.path,{capture(){},open(){opened++;},changed(){loaded();}},()=>{});adapter.setAnnotations([row]);await ready;assert.deepEqual(adapter.readingRanges(),[]);adapter.activate(row);
  assert.deepEqual(requests,[{line:raw.slice(0,raw.indexOf('Code passage.')).split('\n').length-1}]);assert.equal(scrolled,1);assert.equal(opened,1);assert.equal(content.querySelector('[data-other-folded]').dataset.otherFolded,'true');assert.equal(h.contents.get(copy.path),raw);
 }finally{adapter?.dispose();h.dispose();}
});

// Mount the actual chooser contents; the fake Modal has no host window lifecycle.
function mountReadingCopyChooser(h){
 let dialog,closes=0;
 ReadingCopyModal.prototype.open=function(){dialog=this;const el=h.dom.window.document.createElement('div');h.dom.window.document.body.append(el);this.contentEl=el;el.addClass=(...names)=>el.classList.add(...names);el.empty=()=>el.replaceChildren();el.createEl=(tag,options={})=>{const child=h.dom.window.document.createElement(tag);child.textContent=options.text||'';if(options.cls)child.className=options.cls;el.append(child);return child;};this.onOpen();};
 ReadingCopyModal.prototype.close=function(){closes++;this.onClose();};
 return {get dialog(){return dialog;},get closes(){return closes;},restore(){delete ReadingCopyModal.prototype.open;delete ReadingCopyModal.prototype.close;}};
}
test('mobile website chooser opens the selected copy with the original collection and ignores retired buttons',async()=>{
 const h=host(),ui=mountReadingCopyChooser(h);try{
  const url='https://example.org/article',raw='Original collection bytes',note=h.add('Website.md',raw,{'annotation-target':url});
  h.add('Z copy.md','Z',{'annotator-snapshot':1,source:url,'annotator-archive':'Z.json'});const chosen=h.add('A copy.md','A',{'annotator-snapshot':1,source:url+'#section','annotator-archive':'A.json'});
  await h.plugin.onload();Platform.isMobile=true;const opening=h.plugin.openNoteTarget(note),buttons=[...ui.dialog.contentEl.querySelectorAll('button')];assert.deepEqual(buttons.map(b=>b.textContent),['A copy.md','Z copy.md','Cancel']);
  buttons[0].click();await opening;assert.equal(h.opened.length,1);assert.equal(h.opened[0].file,chosen);assert.equal(h.plugin.notes.get(h.plugin.currentFile)?.note?.path || h.plugin.data.associations[chosen.path],note.path);assert.equal(h.contents.get(note.path),raw);
  buttons[1].click();buttons[2].click();await Promise.resolve();assert.equal(h.opened.length,1);assert.equal(ui.closes,1);assert.equal(h.plugin.readingCopyDialogs.size,0);
 }finally{Platform.isMobile=false;h.dispose();ui.restore();}
});
for(const outcome of ['cancel','deleted copy','changed source','changed note','superseded opening','unload'])test(`mobile website chooser safely handles ${outcome}`,async()=>{
 const h=host(),ui=mountReadingCopyChooser(h);try{
  const url='https://example.org/article',note=h.add('Website.md','Original bytes',{'annotation-target':url});const copy=h.add('A.md','A',{'annotator-snapshot':1,source:url});h.add('B.md','B',{'annotator-snapshot':1,source:url});await h.plugin.onload();
  const before=JSON.stringify(h.plugin.data);Platform.isMobile=true;let current=true;const opening=h.plugin.openNoteTarget(note,undefined,'tab',undefined,()=>current);const settled=outcome==='cancel'?opening:assert.rejects(opening,/changed|unloaded/);const buttons=[...ui.dialog.contentEl.querySelectorAll('button')];
  if(outcome==='cancel')buttons[2].click();
  else if(outcome==='unload'){for(const fn of h.plugin.cleanups.splice(0).reverse())fn();}
  else{if(outcome==='deleted copy')h.files.delete(copy.path);if(outcome==='changed source')h.metadata.set(copy.path,{frontmatter:{'annotator-snapshot':1,source:'https://other.test/'}});if(outcome==='changed note')h.metadata.set(note.path,{frontmatter:{'annotation-target':'https://other.test/'}});if(outcome==='superseded opening')current=false;buttons[0].click();}
  await settled;assert.equal(h.opened.length,0);assert.equal(h.contents.get(note.path),'Original bytes');assert.deepEqual(h.plugin.data.associations||{},{});if(outcome!=='unload')assert.equal(JSON.stringify(h.plugin.data),before);assert.equal(h.plugin.readingCopyDialogs.size,0);
 }finally{Platform.isMobile=false;h.dispose();ui.restore();}
});

test('legacy settings adopt original defaults once, retain opaque nested fields and survive native reopen',async()=>{
 const h=host();try{
 const original={epubSettings:{fontSize:140,readerFuture:'kept'},deafultDarkMode:true,annotationMarkdownSettings:{includePostfix:false,annotationModeByDefault:false,future:{enabled:true}},darkReaderSettings:{brightness:175,contrast:92,sepia:12},opaque:[1,2]};
 h.plugin.data=structuredClone(original);await h.plugin.onload();assert.equal(h.plugin.reader.readingMode,'pagination');assert.equal(h.plugin.reader.theme,'dark');assert.equal(h.plugin.reader.brightness,150);assert.equal(h.plugin.reader.contrast,92);assert.equal(h.plugin.reader.sepia,12);assert.equal(h.plugin.autoOpen,false);
 await h.plugin.savePreferences();assert.equal(h.plugin.data.nativeSettingsVersion,1);assert.deepEqual(h.plugin.data.nativeLegacySnapshot,original);assert.deepEqual(h.plugin.data.annotationMarkdownSettings.future,{enabled:true});assert.deepEqual(h.plugin.data.darkReaderSettings,original.darkReaderSettings);
 const saved=structuredClone(h.plugin.data);const second=host();try{second.plugin.data=saved;await second.plugin.onload();assert.equal(second.plugin.autoOpen,false);assert.equal(second.plugin.reader.fontSize,140);assert.deepEqual(second.plugin.savedData.nativeLegacySnapshot,original);}finally{second.dispose();}
 }finally{h.dispose();}
});
test('fresh defaults differ deliberately from the original plugin: notes open as Markdown, books scroll',async()=>{
 const h=host();try{await h.plugin.onload();assert.equal(h.plugin.autoOpen,false);assert.equal(h.plugin.reader.readingMode,'scroll');
 }finally{h.dispose();}
});
test('Dataview target type controls extensionless downloads and never routes video into website storage',async()=>{
 const h=host();try{const note=h.add('Dataview.md','Unchanged',{'annotation-target':'fallback.pdf','annotation-target-type':'pdf'});let page={'annotation-target':'https://example.org/book','annotation-target-type':['epub']};h.app.plugins.getPlugin=()=>({api:{page:()=>page}});await h.plugin.onload();
 assert.equal(h.plugin.targetKey(note),'remote:https://example.org/book');let requests=0;globalThis.__annotatorTestRequest=async()=>{requests++;return {status:200,arrayBuffer:new Uint8Array([80,75,3,4]).buffer};};await h.plugin.openNoteTarget(note);assert.equal(requests,1);assert.ok(h.opened[0].file.path.endsWith('.epub'));assert.equal(h.contents.get(note.path),'Unchanged');
 page={'annotation-target':'https://example.org/watch','annotation-target-type':'video'};assert.equal(h.plugin.targetKey(note),'video:Dataview.md');assert.equal(h.plugin.noteMatchesSource(note,'web:https://example.org/watch'),false);
 h.app.plugins.getPlugin=()=>({api:{page:()=>{throw new Error('Index rebuilding');}}});h.add('fallback.pdf');assert.equal(h.plugin.targetKey(note),'fallback.pdf');
 }finally{h.dispose();}
});

test('settings from a newer schema refuse startup without writes',async()=>{
 const h=host();try{h.plugin.data={nativeSettingsVersion:999,opaque:'keep'};await assert.rejects(()=>h.plugin.onload(),/newer version of Annotator/);assert.equal(h.plugin.writes.length,0);assert.deepEqual(h.plugin.data,{nativeSettingsVersion:999,opaque:'keep'});}finally{h.dispose();}
});

const {create:storeCreate}=await import('./.generated/codec.mjs');
async function remoteHost(){
 const h=host(),url='https://example.org/remote.pdf',path='Annotator sources/original.pdf',original=new TextEncoder().encode('%PDF-1.7 original').buffer;
 const file=h.add(path);h.binaries.set(path,original);const raw=storeCreate('Original prose\n',{id:'remote1',uri:'urn:x-pdf:original',text:'Comment',tags:[],target:[{source:'urn:x-pdf:original',selector:[{type:'TextQuoteSelector',exact:'Retained passage'}]}]});const note=h.add('Remote annotations.md',raw,{'annotation-target':url});
 h.plugin.data={remoteSources:{[url]:path},associations:{[path]:note.path},opaque:{keep:true}};
 globalThis.__annotatorTestPdfJs=async()=>({getDocument:({data})=>({promise:Promise.resolve({numPages:1,fingerprints:[new TextDecoder().decode(data).includes('original')?'original':'updated'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Retained passage in the document.'}]}),cleanup(){}})}),destroy:async()=>{}})});
 globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 updated').buffer});await h.plugin.onload();h.plugin.currentFile=path;return{...h,url,path,file,note,raw,original};
}
test('the notice after text recognition goes away as the other notices with a button do, and its buttons find the copy where it is now, or say it is gone',async()=>{
 const h=host();try{
  const {Notice}=await import('./.generated/plugin-boundary.mjs');await h.plugin.onload();const w=h.dom.window;
  globalThis.createFragment=build=>{const fragment=w.document.createDocumentFragment();const proto=w.DocumentFragment.prototype;proto.createDiv??=function(o={}){const el=w.document.createElement('div');if(o.text)el.textContent=o.text;this.append(el);return el;};proto.createEl??=function(tag,o={}){const el=w.document.createElement(tag);if(o.text)el.textContent=o.text;for(const[k,v]of Object.entries(o.attr||{}))el.setAttribute(k,v);this.append(el);return el;};w.HTMLElement.prototype.createEl??=proto.createEl;build(fragment);return fragment;};
  const source=h.add('Scan.pdf'),copy=h.add('Scan (searchable).pdf'),note=h.add('Scan notes.md','',{'annotation-target':'Scan.pdf'});h.plugin.notes.set('Scan.pdf',{note,records:[]});
  const offer=()=>{h.plugin.offerSearchableCopy(source,copy,'Text recognised on 2 pages.');return Notice.shown.at(-1);},button=(notice,label)=>[...notice.message.querySelectorAll('button')].find(el=>el.textContent===label);
  let notice=offer();
  assert.equal(notice.duration,15000,'not up until pressed: as long as the notices with Undo');
  button(notice,'Open the copy').click();assert.equal(h.opened.at(-1).file,copy);
  // Renamed since: followed. Moved to the trash: said so, and nothing is opened or written.
  h.files.delete(copy.path);copy.path='Renamed (searchable).pdf';h.files.set(copy.path,copy);button(notice,'Open the copy').click();assert.equal(h.opened.at(-1).file.path,'Renamed (searchable).pdf');
  h.files.delete(copy.path);const opened=h.opened.length,since=Notice.messages.length;
  button(notice,'Open the copy').click();assert.equal(h.opened.length,opened);assert.equal(String(Notice.messages.at(-1)),'Renamed (searchable).pdf is not in the vault any more: it was moved to the trash or deleted.');
  let written=0;h.app.fileManager={processFrontMatter:async()=>{written++;}};
  button(notice,'Annotate the copy from now on').click();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(written,0);assert.equal(Notice.messages.length,since+2);
  // Taken again into a new copy of that name: the buttons of an earlier notice open that one.
  const again=h.add('Renamed (searchable).pdf');button(notice,'Open the copy').click();assert.equal(h.opened.at(-1).file,again);
 }finally{delete globalThis.createFragment;h.dispose();}
});
test('a source kept under a digest is called by the file it was made from: in the sidebar, and in what is made from it',async()=>{
 const {originalName}=await import('./.generated/readers/remote-source.js');
 assert.equal(originalName('https://example.org/papers/remote.pdf?x=1#page=2'),'remote');assert.equal(originalName('file:///Users/me/Zotero/storage/N7SMB24A/Vaswani%20et%20al.%20-%202017%20-%20Attention.pdf'),'Vaswani et al. - 2017 - Attention');
 assert.equal(originalName('https://docdrop.org/x/paper.pdf/'),'paper');assert.equal(originalName('file:///Library/Book%20Title.fb2.zip'),'Book Title');assert.equal(originalName('file:///Library/Book%20Title.fb3'),'Book Title');assert.equal(originalName('file:///Calibre/Kindle%20only%20-%20Jane%20Doe.azw3'),'Kindle only - Jane Doe');assert.equal(originalName('https://example.org/'),'');assert.equal(originalName('not a url'),'');assert.equal(originalName('https://example.org/%E0%A4%A.pdf'),'');
 const h=await remoteHost();try{
  // Obsidian names its own PDF tab by the file; the reader names the source by where it came from.
  assert.equal(h.plugin.sourceTitle(h.path),'remote');assert.equal(h.plugin.sourceTitle('Papers/Own.pdf'),'',"a file of the vault's own is named by its file");
  // In the sidebar, while the source has no note of its own.
  const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...names){this.classList.add(...names);};p.setText=function(text){this.textContent=text;};p.createEl=function(tag,o={}){const e=w.document.createElement(tag);if(o.text)e.textContent=o.text;if(o.cls)e.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))e.setAttribute(k,v);this.append(e);return e;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };
  const content=w.document.createElement('div');w.document.body.append(content);h.plugin.notes.set(h.path,{note:null,records:[]});h.plugin.currentFile=h.path;new AnnotationView({contentEl:content,app:h.app},h.plugin).show();
  assert.equal(content.querySelector('.annotator-head-name').textContent,'remote');
  // A file made from it is named by it, as a file may be named.
  assert.equal(h.plugin.sourceStem(h.file),'remote');h.plugin.sourceTitle=()=>'Odd: name? / with "marks" #one.';assert.equal(h.plugin.sourceStem(h.file),'Odd name with marks one');h.plugin.sourceTitle=()=>'';assert.equal(h.plugin.sourceStem(h.file),'original');
 }finally{h.dispose();}
});
test('remote refresh reviews immutable bytes, retains old sources and notes, and permits offline rollback',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url);assert.equal(candidate.notes[0].review.checks[0].resolved,true);assert.equal(h.plugin.remoteSources[h.url],h.path);assert.equal(h.files.has(candidate.next.path),false);
 const next=await h.plugin.commitRemoteRevision(candidate);assert.equal(h.plugin.data.remoteSources[h.url],next.path);assert.deepEqual(h.binaries.get(h.path),h.original);assert.equal(h.contents.get(h.note.path),h.raw);assert.equal(h.plugin.remoteHistory[h.url].length,2);assert.equal(h.plugin.noteMatchesSource(h.note,h.path),true);assert.equal(h.plugin.noteMatchesSource(h.note,next.path),true);assert.deepEqual(h.plugin.data.opaque,{keep:true});
 globalThis.__annotatorTestRequest=async()=>{throw new Error('Offline');};const rollback=await h.plugin.prepareRemoteRevision(h.url,h.plugin.remoteHistory[h.url][0]);await h.plugin.commitRemoteRevision(rollback);assert.equal(h.plugin.data.remoteSources[h.url],h.path);assert.ok(h.files.has(next.path));assert.equal(h.contents.get(h.note.path),h.raw);
 }finally{h.dispose();}
});
test('remote refresh failures, unchanged content and stale annotations leave the active revision intact',async()=>{
 const h=await remoteHost();try{
 for(const response of [{status:503,arrayBuffer:h.original},{status:200,arrayBuffer:new TextEncoder().encode('<html>Sign in</html>').buffer}]){globalThis.__annotatorTestRequest=async()=>response;await assert.rejects(()=>h.plugin.prepareRemoteRevision(h.url));assert.equal(h.plugin.remoteSources[h.url],h.path);assert.equal(h.plugin.writes.length,0);}
 globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:h.original});assert.equal(await h.plugin.prepareRemoteRevision(h.url),null);assert.equal(h.plugin.writes.length,0);
 globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 updated').buffer});const candidate=await h.plugin.prepareRemoteRevision(h.url);h.contents.set(h.note.path,h.raw+'External edit\n');await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/Annotations changed/);assert.equal(h.plugin.remoteSources[h.url],h.path);assert.equal(h.plugin.writes.length,0);
 }finally{h.dispose();}
});
test('revision metadata save failure repairs selection and never overwrites retained files',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url),save=h.plugin.saveData.bind(h.plugin);let attempts=0;h.plugin.saveData=async data=>{attempts++;if(attempts===1)throw new Error('Disk unavailable');return save(data);};await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/Could not save/);assert.equal(h.plugin.remoteSources[h.url],h.path);assert.equal(h.plugin.data.remoteSources[h.url],h.path);assert.deepEqual(h.binaries.get(h.path),h.original);assert.equal(h.contents.get(h.note.path),h.raw);assert.ok(h.files.has(candidate.next.path));
 }finally{h.dispose();}
});
test('refresh refuses cache changes, path collisions and concurrent stale commits',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url);h.binaries.set(h.path,new TextEncoder().encode('%PDF-1.7 externally edited').buffer);await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/cached source changed/);h.binaries.set(h.path,h.original);
 h.add(candidate.next.path,'Different file');await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/not overwritten/);h.files.delete(candidate.next.path);h.contents.delete(candidate.next.path);
 const results=await Promise.allSettled([h.plugin.commitRemoteRevision(candidate),h.plugin.commitRemoteRevision(candidate)]);assert.equal(results[0].status,'fulfilled');assert.equal(results[1].status,'rejected');assert.equal(h.plugin.remoteHistory[h.url].length,2);assert.equal(h.contents.get(h.note.path),h.raw);
 }finally{h.dispose();}
});

test('a newly added collection or an edit during staging invalidates a remote review',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url);const extra=h.add('Additional.md',h.raw,{'annotation-target':h.url});await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/collections changed/);h.files.delete(extra.path);
 const createBinary=h.app.vault.createBinary;h.app.vault.createBinary=async(...args)=>{const file=await createBinary(...args);h.contents.set(h.note.path,h.raw+'Edit while staging\n');return file;};await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/changed while staging/);assert.equal(h.plugin.remoteSources[h.url],h.path);assert.equal(h.plugin.writes.length,0);
 }finally{h.dispose();}
});
test('queued preference writes retain the selected revision and cached history follows source renames',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url),save=h.plugin.saveData.bind(h.plugin);let release,started;const gate=new Promise(resolve=>release=resolve),begun=new Promise(resolve=>started=resolve);h.plugin.saveData=async data=>{started();await gate;return save(data);};const commit=h.plugin.commitRemoteRevision(candidate);await begun;h.plugin.customDefaultPath='Latest/';const preference=h.plugin.savePreferences();release();const file=await commit;await preference;assert.equal(h.plugin.data.remoteSources[h.url],file.path);assert.equal(h.plugin.data.customDefaultPath,'Latest/');
 const old=file.path;h.files.delete(old);file.path='Renamed revision.pdf';h.files.set(file.path,file);h.binaries.set(file.path,h.binaries.get(old));h.events.get('vault:rename')(file,old);await h.plugin.persistQueue;assert.equal(h.plugin.data.remoteSources[h.url],file.path);assert.ok(h.plugin.data.remoteHistory[h.url].some(entry=>entry.path===file.path));assert.equal(h.plugin.noteMatchesSource(h.note,h.path),true);
 }finally{h.dispose();}
});
test('a write reported failed after storage success rolls back selection without losing later preferences',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url),save=h.plugin.saveData.bind(h.plugin);let first=true;h.plugin.saveData=async data=>{await save(data);if(first){first=false;h.plugin.customDefaultPath='Still saved/';void h.plugin.savePreferences();throw Error('Write acknowledgement failed');}};await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/Could not save/);await h.plugin.persistQueue;assert.equal(h.plugin.data.remoteSources[h.url],h.path);assert.equal(h.plugin.data.customDefaultPath,'Still saved/');assert.equal(h.contents.get(h.note.path),h.raw);
 }finally{h.dispose();}
});

test('a partial staged write is detected before any revision selection is saved',async()=>{
 const h=await remoteHost();try{const candidate=await h.plugin.prepareRemoteRevision(h.url),write=h.app.vault.createBinary;h.app.vault.createBinary=async(path,bytes)=>write(path,bytes.slice(0,6));await assert.rejects(()=>h.plugin.commitRemoteRevision(candidate),/staged revision could not be verified/);assert.equal(h.plugin.remoteSources[h.url],h.path);assert.equal(h.plugin.writes.length,0);assert.deepEqual(h.binaries.get(h.path),h.original);
 }finally{h.dispose();}
});

const {readAll:storeRead,update:storeUpdate}=await import('./.generated/codec.mjs');
async function draftHost(saved){
 const h=host(),file=h.add('draft.pdf'),row={id:'draft1',uri:'urn:x-pdf:draft',text:'Original comment',tags:['original'],target:[{source:'urn:x-pdf:draft',selector:[{type:'TextQuoteSelector',exact:'Passage'}]}]},raw=storeCreate('Unrelated prose\n',row),note=h.add('Draft notes.md',raw,{'annotation-target':file.path});
 h.plugin.data=saved||{associations:{[file.path]:note.path}};h.app.vault.process=async(file,fn)=>h.contents.set(file.path,fn(h.contents.get(file.path)));await h.plugin.onload();await h.plugin.loadNote(file.path);return{...h,file,note,raw,row:storeRead(raw)[0]};
}
test('draft comments and tags survive source switches and cold recovery without writing annotation notes',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('Unfinished comment');h.plugin.updateTags(['unfinished']);const id=h.plugin.activeDraftId;h.plugin.focusSource('another.pdf');assert.equal(h.plugin.editMode,false);assert.equal(h.plugin.recoverableDrafts[0].comment,'Unfinished comment');await h.plugin.savePreferences();assert.equal(h.contents.get(h.note.path),h.raw);
 const reopened=await draftHost(structuredClone(h.plugin.data));try{assert.equal(reopened.plugin.editMode,false);await reopened.plugin.restoreDraft(id);assert.equal(reopened.plugin.comment,'Unfinished comment');assert.deepEqual(reopened.plugin.tags,['unfinished']);assert.equal(reopened.plugin.editing.annotation.text,'Original comment');assert.equal(reopened.contents.get(reopened.note.path),reopened.raw);reopened.plugin.cancelEdit();assert.equal(reopened.plugin.draftSessions.has(id),false);}finally{reopened.dispose();}
 }finally{h.dispose();}
});
test('new captures retain the prior draft and cancellation discards only the current session',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('Keep first');const first=h.plugin.activeDraftId;await h.plugin.beginCapture({file:h.file.path,exact:'Second passage',revision:'old'},'annotate');h.plugin.updateComment('Second draft');const second=h.plugin.activeDraftId;assert.notEqual(first,second);assert.equal(h.plugin.draftSessions.size,2);h.plugin.cancelEdit();assert.equal(h.plugin.draftSessions.has(first),true);assert.equal(h.plugin.draftSessions.has(second),false);
 await h.plugin.restoreDraft(first);h.plugin.updateComment('');h.plugin.updateTags([]);h.plugin.preserveEdit();assert.equal(h.plugin.draftSessions.get(first).comment,'');assert.deepEqual(h.plugin.draftSessions.get(first).tags,[]);
 }finally{h.dispose();}
});
test('typing during an asynchronous save keeps the newer draft and rebases it onto the saved record',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('First version');let release,started;const begun=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve);h.app.vault.process=async(file,fn)=>{started();await gate;h.contents.set(file.path,fn(h.contents.get(file.path)));};const saving=h.plugin.save();await begun;h.plugin.updateComment('Newer draft while saving');release();await saving;
 assert.equal(storeRead(h.contents.get(h.note.path))[0].text,'First version');assert.equal(h.plugin.comment,'Newer draft while saving');assert.equal(h.plugin.editMode,true);assert.equal(h.plugin.editing.annotation.text,'First version');assert.equal(h.plugin.draftSessions.get(h.plugin.activeDraftId).comment,'Newer draft while saving');
 h.app.vault.process=async(file,fn)=>h.contents.set(file.path,fn(h.contents.get(file.path)));await h.plugin.save();assert.equal(storeRead(h.contents.get(h.note.path))[0].text,'Newer draft while saving');assert.equal(h.plugin.draftSessions.size,0);
 }finally{h.dispose();}
});
test('stale edits keep drafts, compare current data, and require an explicit fresh baseline before retry',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('My retained draft');const externallyEdited=storeUpdate(h.raw,{...h.row,text:'External edit'});h.contents.set(h.note.path,externallyEdited);await h.plugin.save();assert.equal(h.contents.get(h.note.path),externallyEdited);assert.equal(h.plugin.editMode,true);assert.equal(h.plugin.draftSessions.get(h.plugin.activeDraftId).comment,'My retained draft');
 const comparison=await h.plugin.draftComparison();assert.equal(comparison.current.text,'External edit');h.plugin.updateComment('A changed draft');await assert.rejects(()=>h.plugin.useCurrentDraftBaseline(comparison),/draft changed/);const fresh=await h.plugin.draftComparison();await h.plugin.useCurrentDraftBaseline(fresh);assert.equal(h.contents.get(h.note.path),externallyEdited);await h.plugin.save();assert.equal(storeRead(h.contents.get(h.note.path))[0].text,'A changed draft');
 }finally{h.dispose();}
});
test('reattaching a recovered passage changes its capture context while retaining comment and tags',async()=>{
 const h=await draftHost();try{await h.plugin.beginCapture({file:h.file.path,exact:'Old passage',revision:'expired'},'annotate');h.plugin.updateComment('Keep comment');h.plugin.updateTags(['keep']);h.plugin.hostFor=()=>({capture:()=>({file:h.file.path,exact:'New selected passage',revision:'current'}),isCurrent:()=>true});await h.plugin.reattachDraft();assert.equal(h.plugin.selection.revision,'current');assert.equal(h.plugin.comment,'Keep comment');assert.deepEqual(h.plugin.tags,['keep']);assert.equal(h.plugin.draftSessions.get(h.plugin.activeDraftId).selection.exact,'New selected passage');assert.equal(h.contents.get(h.note.path),h.raw);
 }finally{h.dispose();}
});
test('sidebar refresh preserves caret and defers rebuilding composing comments and tags',async()=>{
 const h=await draftHost();try{
 const w=h.dom.window,proto=w.HTMLElement.prototype;proto.empty=function(){this.replaceChildren();};proto.addClass=function(...names){this.classList.add(...names);};proto.setText=function(text){this.textContent=text;};proto.createEl=function(tag,options={}){const el=w.document.createElement(tag);if(options.text)el.textContent=options.text;if(options.cls)el.className=options.cls;for(const[k,v]of Object.entries(options.attr||{}))el.setAttribute(k,v);for(const key of ['type','placeholder','value'])if(options[key])el[key]=options[key];this.append(el);return el;};proto.createDiv=function(options){return this.createEl('div',options);};proto.createSpan=function(options){return this.createEl('span',options);}; Object.getPrototypeOf(proto).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 h.plugin.editAnnotation(h.file.path,h.row);const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();await Promise.resolve();let editor=content.querySelector('textarea');editor.value='Draft text';editor.dispatchEvent(new w.Event('input'));editor.focus();editor.setSelectionRange(3,6);view.show();await Promise.resolve();editor=content.querySelector('textarea');assert.equal(w.document.activeElement,editor);assert.equal(editor.value,'Draft text');assert.equal(editor.selectionStart,3);assert.equal(editor.selectionEnd,6);
 editor.dispatchEvent(new w.CompositionEvent('compositionstart'));let saves=0,cancels=0;const save=h.plugin.save,cancel=h.plugin.cancelEdit;h.plugin.save=async()=>{saves++;};h.plugin.cancelEdit=()=>{cancels++;};editor.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,isComposing:true}));editor.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(saves,0);assert.equal(cancels,0);h.plugin.save=save;h.plugin.cancelEdit=cancel;view.show();assert.equal(content.querySelector('textarea'),editor);editor.value='日本語 draft';editor.dispatchEvent(new w.Event('input'));editor.dispatchEvent(new w.CompositionEvent('compositionend'));await new Promise(resolve=>setTimeout(resolve,5));assert.equal(content.querySelector('textarea').value,'日本語 draft');assert.equal(h.plugin.comment,'日本語 draft');const tags=content.querySelector('[aria-label="Annotation tags"]');tags.focus();tags.value='标签, ';tags.dispatchEvent(new w.Event('input'));tags.dispatchEvent(new w.CompositionEvent('compositionstart'));view.show();assert.equal(content.querySelector('[aria-label="Annotation tags"]'),tags);tags.value='标签, reading, ';tags.dispatchEvent(new w.Event('input'));tags.dispatchEvent(new w.CompositionEvent('compositionend'));await new Promise(resolve=>setTimeout(resolve,5));assert.equal(content.querySelector('[aria-label="Annotation tags"]').value,'标签, reading, ');assert.deepEqual(h.plugin.tags,['标签','reading']);await view.onClose();
 }finally{h.dispose();}
});

test('invalid recovery entries are backed up while valid draft extensions survive editing',async()=>{
 const valid={id:'future-draft',file:'draft.pdf',comment:'Retain me',tags:[],updated:'2026-11-01',selection:{file:'draft.pdf',exact:'Passage',revision:'old'},futureExtension:{keep:true}},broken={id:'broken',comment:'Keep raw recovery'};
 const h=await draftHost({nativeDrafts:[valid,broken],associations:{'draft.pdf':'Draft notes.md'}});try{await h.plugin.restoreDraft(valid.id);h.plugin.updateComment('Edited retained draft');await h.plugin.savePreferences();assert.deepEqual(h.plugin.data.nativeDraftsRecovery,[valid,broken]);assert.deepEqual(h.plugin.data.nativeDrafts[0].futureExtension,{keep:true});assert.equal(h.contents.get(h.note.path),h.raw);}finally{h.dispose();}
});
test('a deleted annotation cannot be implicitly recreated by recovering and saving its edit',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('Keep after deletion');h.contents.set(h.note.path,'Unrelated prose\n');await h.plugin.save();assert.equal(h.contents.get(h.note.path),'Unrelated prose\n');const comparison=await h.plugin.draftComparison();assert.equal(comparison.current,undefined);await assert.rejects(()=>h.plugin.useCurrentDraftBaseline(comparison),/deleted/);assert.equal(h.plugin.draftSessions.get(h.plugin.activeDraftId).comment,'Keep after deletion');}finally{h.dispose();}
});

test('finishing an asynchronous deletion does not clear another annotation draft',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);let release,started;const begun=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve);h.app.vault.process=async(file,fn)=>{started();await gate;h.contents.set(file.path,fn(h.contents.get(file.path)));};const deleting=h.plugin.deleteSelected();await begun;
 const other=h.add('other.pdf'),row={...h.row,id:'other'},raw=storeCreate('Other prose\n',row),note=h.add('Other notes.md',raw,{'annotation-target':other.path});h.plugin.notes.set(other.path,{note,records:storeRead(raw)});h.plugin.editAnnotation(other.path,storeRead(raw)[0]);h.plugin.updateComment('Keep this other draft');release();await deleting;assert.equal(h.plugin.currentFile,other.path);assert.equal(h.plugin.comment,'Keep this other draft');assert.equal(h.plugin.editMode,true);assert.equal(h.contents.get(note.path),raw);assert.equal(storeRead(h.contents.get(h.note.path)).length,0);
 }finally{h.dispose();}
});

test('source rename retains active draft paths and recovery content without rewriting selectors',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('Keep through rename');const id=h.plugin.activeDraftId,old=h.file.path;h.files.delete(old);h.file.path='renamed.pdf';h.files.set(h.file.path,h.file);h.events.get('vault:rename')(h.file,old);await h.plugin.persistQueue;assert.equal(h.plugin.currentFile,h.file.path);assert.equal(h.plugin.editing.file,h.file.path);assert.equal(h.plugin.comment,'Keep through rename');assert.equal(h.plugin.data.nativeDrafts.find(session=>session.id===id).file,h.file.path);assert.deepEqual(h.plugin.editing.annotation.target,h.row.target);assert.equal(h.contents.get(h.note.path),h.raw);}finally{h.dispose();}
});

test('absolute and file targets inside the vault open the original file without caching or rewriting notes',async()=>{
 const h=host();try{
 h.app.vault.adapter.getBasePath=()=>'/Users/test/Vault';const file=h.add('Books/Paper #1.pdf'),note=h.add('Local.md','Unchanged',{'annotation-target':'file:///Users/test/Vault/Books/Paper%20%231.pdf#page=2'});await h.plugin.onload();
 assert.equal(h.plugin.targetKey(note),file.path);await h.plugin.openNoteTarget(note);assert.equal(h.opened[0].file,file);
 const uri='file:///Users/test/Vault/Books/Paper%20%231.pdf';assert.equal(h.plugin.data.localVaultTargets[uri],file.path);delete h.app.vault.adapter.getBasePath;Platform.isMobile=true;assert.equal(h.plugin.targetKey(note),file.path);Platform.isMobile=false;h.app.vault.adapter.getBasePath=()=>'/Users/test/Vault';assert.equal(h.contents.get(note.path),'Unchanged');assert.deepEqual(h.plugin.remoteSources,{});
 h.metadata.get(note.path).frontmatter['annotation-target']='/Users/test/Vault/Books/Paper #1.pdf';assert.equal(h.plugin.targetKey(note),file.path);
 h.metadata.get(note.path).frontmatter['annotation-target']='Paper #1.pdf';h.plugin.customDefaultPath='/Users/test/Vault/Books/';assert.equal(h.plugin.targetKey(note),file.path);
 }finally{h.dispose();}
});
test('external file targets use reviewed immutable copies, keep originals/notes, and reopen offline on mobile',async()=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),directory=await fs.mkdtemp(path.join(os.tmpdir(),'annotator-local-host-')),h=host();
 try{
 const external=path.join(directory,'Paper #1.pdf'),original=Buffer.from('%PDF-1.7 original'),updated=Buffer.from('%PDF-1.7 updated');await fs.writeFile(external,original);
 const note=h.add('Local.md','Unchanged',{'annotation-target':external});h.app.vault.adapter.getBasePath=()=>'/unrelated/vault';
 globalThis.__annotatorTestPdfJs=async()=>({getDocument:({data})=>({promise:Promise.resolve({numPages:1,fingerprints:[new TextDecoder().decode(data).includes('original')?'original':'updated'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Retained passage'}]})})}),destroy:async()=>{}})});
 globalThis.__annotatorTestRequest=async()=>{throw new Error('Local files must not use HTTP');};await h.plugin.onload();assert.ok(h.plugin.targetKey(note).startsWith('remote:file:'));await h.plugin.openNoteTarget(note);
 const first=h.opened[0].file,uri=Object.keys(h.plugin.remoteSources)[0];assert.ok(first.path.startsWith('Annotator sources/'));assert.deepEqual(Buffer.from(h.binaries.get(first.path)),original);assert.deepEqual(await fs.readFile(external),original);assert.equal(h.contents.get(note.path),'Unchanged');
 await fs.writeFile(external,updated);const candidate=await h.plugin.prepareRemoteRevision(uri);assert.equal(h.plugin.remoteSources[uri],first.path);const next=await h.plugin.commitRemoteRevision(candidate);assert.notEqual(next.path,first.path);assert.deepEqual(Buffer.from(h.binaries.get(first.path)),original);assert.deepEqual(await fs.readFile(external),updated);assert.equal(h.plugin.noteMatchesSource(note,first.path),true);assert.equal(h.plugin.noteMatchesSource(note,next.path),true);
 await fs.rm(external);Platform.isMobile=true;await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file,next);const rollback=await h.plugin.prepareRemoteRevision(uri,h.plugin.remoteHistory[uri].find(entry=>entry.path===first.path));await h.plugin.commitRemoteRevision(rollback);assert.equal(h.plugin.targetKey(note),first.path);assert.equal(h.contents.get(note.path),'Unchanged');
 h.plugin.currentFile=first.path;await assert.rejects(()=>h.plugin.prepareRemoteRevision(uri),/desktop/);
 }finally{Platform.isMobile=false;h.dispose();await fs.rm(directory,{recursive:true,force:true});}
});
test('initial source association failure retains verified bytes for retry without overwriting a collision',async()=>{
 const h=host();try{
 const url='https://example.org/retry.pdf',note=h.add('Retry.md','Unchanged',{'annotation-target':url});globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 retained').buffer});await h.plugin.onload();
 const save=h.plugin.saveData.bind(h.plugin);let attempts=0;h.plugin.saveData=async value=>{if(++attempts===1)throw new Error('Storage failed');return save(value);};await assert.rejects(()=>h.plugin.openNoteTarget(note),/association/);assert.equal(h.plugin.remoteSources[url],undefined);assert.equal(h.plugin.data.remoteSources[url],undefined);
 const cached=[...h.binaries.keys()][0],bytes=h.binaries.get(cached).slice(0);await h.plugin.openNoteTarget(note);assert.equal(h.plugin.targetKey(note),cached);assert.deepEqual(h.binaries.get(cached),bytes);assert.equal(h.contents.get(note.path),'Unchanged');
 // Settings that lost the copy (not synced here): the copy is found by its name, which follows from the note's target, and is read as it is.
 delete h.plugin.remoteSources[url];delete h.plugin.targetCopies[url];await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file.path,cached);assert.equal(h.plugin.targetKey(note),cached);
 // A different file where a new copy would go is never overwritten.
 delete h.plugin.remoteSources[url];delete h.plugin.targetCopies[url];h.plugin.copyByName=async()=>null;h.binaries.set(cached,new TextEncoder().encode('Different retained file').buffer);await assert.rejects(()=>h.plugin.openNoteTarget(note),/different bytes/);assert.equal(new TextDecoder().decode(h.binaries.get(cached)),'Different retained file');
 }finally{h.dispose();}
});

test('external EPUB copies use the real archive parser and reconnect from persisted settings after originals disappear',async()=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),{pathToFileURL}=await import('node:url'),{fidelityBook}=await import('./support/fidelity-fixture.mjs');
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'annotator-epub-local-')),h=host();let reopened;
 try{
 const external=path.join(directory,'Book #1.epub'),bytes=await fidelityBook();await fs.writeFile(external,bytes);const uri=pathToFileURL(external).href,note=h.add('Local EPUB.md','Unchanged prose',{'annotation-target':uri});await h.plugin.onload();await h.plugin.openNoteTarget(note);const cached=h.opened[0].file;
 assert.ok(cached.path.endsWith('.epub'));assert.deepEqual(new Uint8Array(h.binaries.get(cached.path)),bytes);assert.deepEqual(new Uint8Array(await fs.readFile(external)),bytes);assert.equal(h.contents.get(note.path),'Unchanged prose');
 const saved=structuredClone(h.plugin.data);await fs.rm(external);reopened=host();reopened.add(note.path,'Unchanged prose',{'annotation-target':uri});reopened.add(cached.path);reopened.binaries.set(cached.path,h.binaries.get(cached.path));reopened.plugin.data=saved;await reopened.plugin.onload();Platform.isMobile=true;await reopened.plugin.openNoteTarget(reopened.files.get(note.path));assert.equal(reopened.opened[0].file.path,cached.path);assert.equal(reopened.contents.get(note.path),'Unchanged prose');
 Platform.isMobile=false;const invalid=path.join(directory,'Bad.epub');await fs.writeFile(invalid,new Uint8Array([80,75,3,4]));const bad=h.add('Bad EPUB.md','Unchanged',{'annotation-target':pathToFileURL(invalid).href}),count=h.binaries.size;await assert.rejects(()=>h.plugin.openNoteTarget(bad));assert.equal(h.binaries.size,count);assert.equal(h.contents.get(bad.path),'Unchanged');
 }finally{Platform.isMobile=false;reopened?.dispose();h.dispose();await fs.rm(directory,{recursive:true,force:true});}
});
test('desktop file aliases follow in-vault renames and are adopted after reopening without a desktop base path',async()=>{
 const h=host();let reopened;try{
 h.app.vault.adapter.getBasePath=()=>'/Users/desktop/Vault';const file=h.add('Books/p.pdf'),uri='file:///Users/desktop/Vault/Books/p.pdf',note=h.add('Alias.md','Unchanged',{'annotation-target':uri});await h.plugin.onload();await h.plugin.openNoteTarget(note);
 const old=file.path;h.files.delete(old);file.path='Renamed/p.pdf';h.files.set(file.path,file);h.events.get('vault:rename')(file,old);await h.plugin.persistQueue;assert.equal(h.plugin.data.localVaultTargets[uri],file.path);
 reopened=host();reopened.plugin.data=structuredClone(h.plugin.data);reopened.add(file.path);const mobileNote=reopened.add(note.path,'Unchanged',{'annotation-target':uri});await reopened.plugin.onload();Platform.isMobile=true;assert.equal(reopened.plugin.targetKey(mobileNote),file.path);await reopened.plugin.openNoteTarget(mobileNote);assert.equal(reopened.opened[0].file.path,file.path);assert.equal(reopened.contents.get(note.path),'Unchanged');
 }finally{Platform.isMobile=false;reopened?.dispose();h.dispose();}
});


test('compiled CommonJS plugin startup does not load filesystem modules; explicit desktop access does',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm'),code=await readFile(new URL('./.generated/plugin-boundary.cjs',import.meta.url),'utf8'),dom=new JSDOM('<body></body>');
 let filesystemCalls=0;const module={exports:{}};
 let processCalls=0;
 try{runInNewContext(code,{module,exports:module.exports,require:name=>{if(name==='fs')filesystemCalls++;if(name==='child_process')processCalls++;return nodeRequire(name);},window:dom.window,document:dom.window.document,TextEncoder,TextDecoder,crypto,setTimeout,clearTimeout,setInterval,clearInterval,console});
 assert.equal(filesystemCalls,0);
 // Outside the desktop app neither is loaded: the call stops before it asks.
 const {Platform:bundled}=module.exports;bundled.isDesktop=false;await assert.rejects(()=>module.exports.Native.prototype.desktopFileSystem(),/desktop app only/);await assert.rejects(()=>module.exports.Native.prototype.desktopScriptRunner(),/desktop app/);assert.equal(filesystemCalls+processCalls,0);bundled.isDesktop=true;
 const fs=await module.exports.Native.prototype.desktopFileSystem();assert.equal(typeof fs.open,'function');assert.equal(filesystemCalls,1);
 // Programs are run only to ask DEVONthink for a file, and what runs them is loaded only then.
 assert.equal(processCalls,0);const run=await module.exports.Native.prototype.desktopScriptRunner();assert.equal(typeof run,'function');assert.equal(processCalls,1);
 }finally{dom.window.close();}
});


test('video notes route to a collection-specific native view without opening an ordinary source or recursing through default-open events',async()=>{
 const h=host();try{
 const target='https://www.youtube.com/watch?v=M7lc1UVf-VE',first=h.add('first.md','First note',{'annotation-target-type':'video','annotation-target':target}),second=h.add('second.md','Second note',{'annotation-target-type':'video','annotation-target':target}),states=[];
 h.app.workspace.getLeaf=()=>({setViewState:async state=>{states.push(state);h.events.get('file-open')?.(h.files.get(state.state.file));}});
 await h.plugin.onload();h.plugin.autoOpen=true;
 assert.equal(h.plugin.targetKey(first),'video:first.md');assert.equal(h.plugin.noteMatchesSource(first,'web:'+target),false);
 await h.plugin.openNoteTarget(first);await h.plugin.openNoteTarget(second);
 assert.deepEqual(states.map(state=>[state.type,state.state.file]),[['annotator-native-video','first.md'],['annotator-native-video','second.md']]);assert.equal(h.opened.length,0);assert.equal(h.plugin.notes.size,0);
 assert.equal(h.contents.get(first.path),'First note');assert.equal(h.contents.get(second.path),'Second note');
 }finally{h.dispose();}
});

test('video draft recovery has one pane owner and refuses overwriting a different unfinished session',async()=>{
 const h=host();try{await h.plugin.onload();const first=h.plugin.videoCallbacks(),second=h.plugin.videoCallbacks(),target='https://youtu.be/M7lc1UVf-VE',draft={version:1,session:'session1',note:'video.md',target,id:'video1',title:'Pending',time:'12.5',comment:'Comment'};
 await first.saveDraft(draft.note,target,draft,draft.session);assert.deepEqual(first.draft(draft.note,target),draft);assert.equal(second.draft(draft.note,target),null);
 await assert.rejects(second.saveDraft(draft.note,target,{...draft,session:'session2'},'session2'),/Another unfinished draft/);
 await assert.rejects(second.saveDraft(draft.note,target,null,draft.session),/Another unfinished draft/);
 first.release();assert.deepEqual(second.draft(draft.note,target),draft);await second.saveDraft(draft.note,target,null,draft.session);
 assert.equal(first.draft(draft.note,target),null);await first.saveDraft('other.md',target,{...draft,note:'other.md',session:'session3'},'session3');assert.equal(first.draft('other.md',target).note,'other.md');
 const key=JSON.stringify(['damaged.md',target]);h.plugin.savedData.nativeVideoDrafts[key]={version:999,comment:'Retain this original value'};
 await first.saveDraft('damaged.md',target,{...draft,note:'damaged.md',session:'session4'},'session4');assert.deepEqual(h.plugin.savedData.nativeVideoDraftsRecovery[key],{version:999,comment:'Retain this original value'});
 }finally{h.dispose();}
});


test('two native PDF panes retain separate collections and captured writes never fall through to another pane',async()=>{
 const h=host();const {create,readAll}=await import('./.generated/codec.mjs'),{collectionKey}=await import('./.generated/readers/collection-context.js');
 try{
 const pdf=h.add('paper.pdf'),uri='urn:x-pdf:collectionfixture',row=(id,text)=>({id,text,tags:[],uri,target:[{source:uri}]}),first=h.add('First.md',create('First prose\n',row('first1','First comment')),{'annotation-target':'paper.pdf'}),second=h.add('Second.md',create('Second prose\n',row('second1','Second comment')),{'annotation-target':'paper.pdf'}),firstBefore=h.contents.get(first.path),secondBefore=h.contents.get(second.path);
 h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 const leaves=[];let active=null,next=null;
 class Leaf extends WorkspaceLeaf{constructor(){super();this.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(this.contentEl);this.app=h.app;this.view=new FileView(this);this.view.file=pdf;this.view.getViewType=()=>'pdf';this.view.getState=()=>({file:pdf.path,page:4});this.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['collectionfixture'],numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:'Test PDF passage'}]})})}}}}};}async openFile(file){this.view.file=file;}}
 const one=new Leaf(),two=new Leaf();leaves.push(one,two);h.app.workspace.getLeavesOfType=type=>type==='pdf'?leaves:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>active;h.app.workspace.getLeaf=()=>next;h.app.workspace.iterateAllLeaves=fn=>{for(const leaf of leaves)if(fn(leaf))break;};h.app.vault.process=async(file,change)=>h.contents.set(file.path,change(h.contents.get(file.path)));
 await h.plugin.onload();next=one;active=one;await h.plugin.openNoteTarget(first);next=two;active=two;await h.plugin.openNoteTarget(second);await Promise.all([...h.plugin.bindings.values()].map(binding=>binding.host.loading));
 const key1=collectionKey(pdf.path,first.path),key2=collectionKey(pdf.path,second.path);
 assert.equal(h.plugin.bindings.get(one.view).file,key1);assert.equal(h.plugin.bindings.get(two.view).file,key2);assert.deepEqual(h.plugin.bindings.get(one.view).host.records.map(r=>r.id),['first1']);assert.deepEqual(h.plugin.bindings.get(two.view).host.records.map(r=>r.id),['second1']);assert.equal(h.plugin.associations[pdf.path],first.path);assert.equal(h.contents.get(first.path),firstBefore);assert.equal(h.contents.get(second.path),secondBefore);
 const state=two.view.getState();assert.deepEqual(state.annotatorCollection,{source:pdf.path,note:second.path});assert.equal(state.page,4);
 const capture={file:pdf.path,exact:'PDF',prefix:'Test ',suffix:' passage',page:1,start:5,end:8,revision:`${pdf.path}:1:0:${h.plugin.bindings.get(one.view).host.generation}`};const owner=h.plugin.bindings.get(one.view).owner;await h.plugin.beginCapture({...capture,file:key1,nativeOwner:owner},'annotate');h.plugin.updateComment('Written into first collection');await h.plugin.save();assert.equal(readAll(h.contents.get(first.path)).length,2);assert.equal(h.contents.get(second.path),secondBefore);
 const firstSaved=h.contents.get(first.path);h.plugin.editAnnotation(key2,h.plugin.notes.get(key2).records[0]);h.plugin.updateComment('Second edited');await h.plugin.save();assert.equal(h.contents.get(first.path),firstSaved);assert.equal(readAll(h.contents.get(second.path))[0].text,'Second edited');
 const three=new Leaf();leaves.push(three);next=three;active=three;await h.plugin.openNoteTarget(first);
 await h.plugin.beginCapture({...capture,file:key1,nativeOwner:owner},'annotate');h.plugin.updateComment('Retain after original pane closes');const before=h.contents.get(first.path);leaves.splice(leaves.indexOf(one),1);h.plugin.bindSources();await h.plugin.save();assert.equal(h.contents.get(first.path),before);assert.equal(h.plugin.comment,'Retain after original pane closes');assert.equal(h.plugin.editMode,true);
 const reopened=new Leaf();leaves.push(reopened);await reopened.setViewState({type:'pdf',state});h.plugin.bindSources();await h.plugin.loadNote(key2);assert.equal(h.plugin.sourceKey(reopened.view),key2);assert.equal(h.plugin.bindings.get(reopened.view).host.records[0].text,'Second edited');assert.equal(h.plugin.associations[pdf.path],first.path);
 const priorPdf=pdf.path;h.files.delete(priorPdf);pdf.path='renamed.pdf';h.files.set(pdf.path,pdf);h.metadata.get(first.path).frontmatter['annotation-target']=pdf.path;h.metadata.get(second.path).frontmatter['annotation-target']=pdf.path;h.events.get('vault:rename')(pdf,priorPdf);
 const renamedFirst=collectionKey(pdf.path,first.path),renamedSecond=collectionKey(pdf.path,second.path);await h.plugin.loadNote(renamedFirst);await h.plugin.loadNote(renamedSecond);assert.equal(h.plugin.bindings.get(three.view).file,renamedFirst);assert.equal(h.plugin.bindings.get(two.view).file,renamedSecond);assert.equal(h.plugin.comment,'Retain after original pane closes');assert.equal(h.contents.get(first.path),before);
 const priorNote=first.path,meta=h.metadata.get(priorNote);h.files.delete(priorNote);h.metadata.delete(priorNote);first.path='First renamed.md';h.files.set(first.path,first);h.metadata.set(first.path,meta);h.contents.set(first.path,h.contents.get(priorNote));h.events.get('vault:rename')(first,priorNote);
 const renamedNote=collectionKey(pdf.path,first.path);await h.plugin.loadNote(renamedNote);await h.plugin.loadNote(renamedSecond);assert.equal(h.plugin.bindings.get(three.view).file,renamedNote);assert.deepEqual(three.view.getState().annotatorCollection,{source:pdf.path,note:first.path});assert.equal(h.plugin.notes.get(renamedNote).records.length,2);assert.equal(h.plugin.notes.get(renamedSecond).records[0].text,'Second edited');
 h.files.delete(first.path);h.events.get('vault:delete')(first);assert.match(h.plugin.notes.get(renamedNote).error,/deleted/);assert.deepEqual(h.plugin.bindings.get(three.view).host.records,[]);assert.equal(h.plugin.notes.get(renamedSecond).records[0].text,'Second edited');
 }finally{h.dispose();}
});


test('a cold-restored video leaf reconnects sidebar and command context without requiring an active-leaf-change event',async()=>{
 const h=host();try{
 const note=h.add('video.md','Unchanged',{'annotation-target-type':'video','annotation-target':'https://youtu.be/M7lc1UVf-VE'}),leaf={contentEl:h.dom.window.document.createElement('div'),app:h.app},view=new VideoView(leaf,{});view.file=note;leaf.view=view;
 h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.getLeavesOfType=type=>type==='annotator-native-video'?[leaf]:type==='annotator-sidebar'?[{}]:[];
 await h.plugin.onload();h.plugin.currentFile='previous.pdf';h.plugin.bindSources();assert.equal(h.plugin.activeVideo,view);assert.equal(h.plugin.currentFile,'video:video.md');assert.equal(h.plugin.lastSource,null);
 await assert.rejects(h.plugin.exportJson(),/annotation note/);assert.equal(h.contents.get(note.path),'Unchanged');
 }finally{h.dispose();}
});


test('video transcript companion imports persist independently, refuse replacing either format, and honor explicit vault transcript links',async()=>{
 const h=host();try{const note=h.add('Video.md','Original video note',{ 'annotation-target-type':'video','annotation-target':'clip.mp4' });h.app.vault.create=async(path,text)=>{assert.ok(!h.files.has(path));return h.add(path,text);};const callbacks=h.plugin.videoCallbacks();
 const vtt='WEBVTT\n\n00:01.250 --> 00:03.000\nTranscript passage\n';
 assert.equal(await callbacks.importTranscript(note,vtt,'vtt'),'Video.md.transcript.vtt');assert.equal(h.contents.get(note.path),'Original video note');
 const loaded=await callbacks.transcript(note,'clip.mp4','en',false);assert.equal(loaded.source,'Video.md.transcript.vtt');assert.equal(loaded.cues[0].start,1.25);
 await assert.rejects(callbacks.importTranscript(note,'1\n00:01:00,000 --> 00:01:01,000\nOther\n','srt'),/already configured/);assert.equal(h.files.has('Video.md.transcript.srt'),false);
 h.add('Shared captions.srt','1\n00:00:02,250 --> 00:00:03,000\nShared passage\n');h.metadata.get(note.path).frontmatter['annotation-transcript']='[[Shared captions.srt]]';const linked=await callbacks.transcript(note,'clip.mp4','en',false);assert.equal(linked.cues[0].start,2.25);assert.equal(linked.source,'Shared captions.srt');
 h.metadata.get(note.path).frontmatter['annotation-transcript']='missing.vtt';await assert.rejects(callbacks.transcript(note,'clip.mp4','en',false),/not found/);assert.equal(h.contents.get(note.path),'Original video note');
 }finally{h.dispose();}
});

test('original-ID upgrade restores legacy note tabs into the same leaf after layout readiness',async()=>{
 const h=host();try{
  const registered=new Map();h.plugin.registerView=(type,factory)=>registered.set(type,factory);
  h.plugin.manifest={id:'obsidian-annotator'};
  const ready=[];h.app.workspace.onLayoutReady=fn=>ready.push(fn);
  const source=h.add('Paper.pdf'),note=h.add('Annotations.md','unchanged',{'annotation-target':'Paper.pdf'});
  await h.plugin.onload();assert.ok(registered.has('pdf-annotator'));
  const opened=[],leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async file=>opened.push(file),setViewState:async()=>{}};
  h.dom.window.document.body.append(leaf.contentEl);
  const view=registered.get('pdf-annotator')(leaf);leaf.view=view;view.file=note;
  await view.onLoadFile(note);assert.equal(opened.length,0);h.plugin.autoOpen=true;h.app.workspace.getMostRecentLeaf=()=>leaf;h.events.get('file-open')(note);
  for(const fn of ready)fn();
  for(let i=0;i<20;i++)await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(opened,[source]);assert.equal(h.opened.length,0);assert.equal(h.contents.get(note.path),'unchanged');
 }finally{h.dispose();}
});
test('a restored tab of the original plugin is claimed; missing targets retain retry and Markdown recovery',async()=>{
 const h2=host();try{
  const registered=new Map(),ready=[];h2.plugin.registerView=(type,factory)=>registered.set(type,factory);h2.plugin.manifest={id:'obsidian-annotator'};h2.app.workspace.onLayoutReady=fn=>ready.push(fn);
  const note=h2.add('Missing.md','keep');await h2.plugin.onload();const states=[],leaf={app:h2.app,contentEl:h2.dom.window.document.createElement('div'),setViewState:async state=>states.push(state)};
  const view=registered.get('pdf-annotator')(leaf);leaf.view=view;view.file=note;await view.onLoadFile(note);
  for(const fn of ready)fn();await new Promise(resolve=>setTimeout(resolve,0));
  const buttons=[...leaf.contentEl.querySelectorAll('button')];assert.deepEqual(buttons.map(b=>b.textContent),['Retry opening reader','Open Markdown']);buttons[1].click();assert.equal(states[0].state.file,note.path);assert.equal(h2.contents.get(note.path),'keep');
  await view.onUnloadFile();const count=states.length;for(const fn of ready)fn();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(states.length,count);
 }finally{h2.dispose();}
});
test('original-ID startup checkpoints raw disk state before a native preference save',async()=>{
 const h=host();try{
  h.plugin.manifest={id:'obsidian-annotator'};
  const dataPath='.obsidian/plugins/obsidian-annotator/data.json',workspace='.obsidian/workspace.json',raw='{ "epubSettings": {"fontSize": 125} }\r\n';
  h.add(dataPath,raw);h.add(workspace,'{"type":"pdf-annotator","state":{"file":"Note.md"}}');h.plugin.data=JSON.parse(raw);
  await h.plugin.onload();await h.plugin.savePreferences();
  const saved=JSON.parse(h.contents.get('.obsidian/plugins/obsidian-annotator/native-upgrade-backup-v1.json'));
  assert.equal(saved.files[dataPath],raw);assert.equal(saved.files[workspace],h.contents.get(workspace));assert.equal(h.plugin.data.nativeSettingsVersion,1);
 }finally{h.dispose();}
});
test('a restored legacy tab cannot replace its new document after a delayed source download',async()=>{
 const h=host();try{
  const factories=new Map(),ready=[];h.plugin.manifest={id:'obsidian-annotator'};h.plugin.registerView=(type,factory)=>factories.set(type,factory);h.app.workspace.onLayoutReady=fn=>ready.push(fn);
  const note=h.add('Remote.md','unchanged',{'annotation-target':'https://example.org/slow.pdf'});
  let resolveRequest,started;const began=new Promise(resolve=>started=resolve);
  globalThis.__annotatorTestRequest=async()=>{started();return new Promise(resolve=>resolveRequest=resolve);};
  await h.plugin.onload();const opened=[],leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async file=>opened.push(file)};
  const view=factories.get('pdf-annotator')(leaf);leaf.view=view;view.file=note;await view.onLoadFile(note);for(const fn of ready)fn();await began;
  await view.onUnloadFile();leaf.view={newDocument:true};resolveRequest({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer});
  for(let i=0;i<20;i++)await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(opened.length,0);assert.equal(h.opened.length,0);assert.equal(h.contents.get(note.path),'unchanged');assert.deepEqual(leaf.view,{newDocument:true});
 }finally{h.dispose();}
});
test('older native settings adopt retained appearance once and preserve opaque reader options across saves',async()=>{
 const h=host();try{
  h.plugin.data={nativeSettingsVersion:1,reader:{theme:'dark',fontSize:130,brightness:105,future:{keep:['opaque']}},darkReaderSettings:{brightness:140,contrast:90,sepia:20}};
  await h.plugin.onload();assert.equal(h.plugin.reader.brightness,105);assert.equal(h.plugin.reader.contrast,90);assert.equal(h.plugin.reader.sepia,20);assert.equal(h.plugin.reader.fontSize,130);
  await h.plugin.setReader({...h.plugin.reader,contrast:110});assert.deepEqual(h.plugin.data.reader.future,{keep:['opaque']});assert.equal(h.plugin.data.reader.contrast,110);assert.equal(h.plugin.data.darkReaderSettings.contrast,90);
  const second=host();try{second.plugin.data=structuredClone(h.plugin.data);await second.plugin.onload();assert.equal(second.plugin.reader.contrast,110);assert.equal(second.plugin.reader.sepia,20);assert.deepEqual(second.plugin.savedData.reader.future,{keep:['opaque']});}finally{second.dispose();}
 }finally{h.dispose();}
});
test('saved caption companion reopens offline through the plugin boundary and refuses replacement',async()=>{
 const h=host();try{
  const note=h.add('Video.md','original annotation bytes',{'annotation-target':'https://youtu.be/M7lc1UVf-VE','annotation-target-type':'video'});h.app.vault.create=async(path,text)=>h.add(path,text);
  globalThis.__annotatorTestRequest=()=>{throw new Error('Offline: no network allowed');};await h.plugin.onload();const callbacks=h.plugin.videoCallbacks(),text='WEBVTT\n\n00:10.349 --> 00:12.500\nOffline &amp; literal\n';
  const path=await callbacks.importTranscript(note,text,'vtt');const loaded=await callbacks.transcript(note,'https://youtu.be/M7lc1UVf-VE','en',false);assert.equal(loaded.source,path);assert.deepEqual(loaded.cues,[{start:10.349,end:12.5,text:'Offline & literal'}]);
  await assert.rejects(callbacks.importTranscript(note,'WEBVTT\n\n00:00.000 --> 00:01.000\nReplacement\n','vtt'),/already configured/);assert.equal(h.contents.get(path),text);assert.equal(h.contents.get(note.path),'original annotation bytes');
 }finally{h.dispose();}
});

test('sidebar category counts include visible orphan threads while nested replies stay with their parent',async()=>{
 const h=await draftHost();try{
 const w=h.dom.window,proto=w.HTMLElement.prototype;proto.empty=function(){this.replaceChildren();};proto.addClass=function(...names){this.classList.add(...names);};proto.setText=function(text){this.textContent=text;};proto.createEl=function(tag,options={}){const el=w.document.createElement(tag);if(options.text)el.textContent=options.text;if(options.cls)el.className=options.cls;for(const[k,v]of Object.entries(options.attr||{}))el.setAttribute(k,v);for(const key of ['type','placeholder','value'])if(options[key])el[key]=options[key];this.append(el);return el;};proto.createDiv=function(options){return this.createEl('div',options);};proto.createSpan=function(options){return this.createEl('span',options);}; Object.getPrototypeOf(proto).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const root={...h.row,id:'highlight',text:'Highlight comment'},note={id:'note',uri:h.row.uri,text:'Page note',tags:[],target:[{source:h.row.uri}]},reply={...note,id:'reply',text:'Note reply',references:['note']},orphan={...note,id:'orphan',text:'Orphan reply',references:['missing']},nested={...note,id:'nested',text:'Nested orphan reply',references:['missing','orphan']};
 const state=h.plugin.notes.get(h.file.path);state.records=[root,note,reply,orphan,nested];h.plugin.currentFile=h.file.path;
 const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();
 const tabs=()=>[...content.querySelectorAll('[role=tab]')].map(el=>el.textContent),roots=()=>content.querySelectorAll('.annotator-card-list > .annotator-native-card').length;
 assert.deepEqual(tabs(),['Annotations 2','Page Notes 1']);assert.equal(roots(),2);
 const tabNodes=()=>[...content.querySelectorAll('[role=tab]')];assert.deepEqual(tabNodes().map(el=>el.tabIndex),[0,-1]);let panel=content.querySelector('[role=tabpanel]');assert.equal(panel.getAttribute('aria-labelledby'),tabNodes()[0].id);assert.equal(tabNodes()[0].getAttribute('aria-controls'),panel.id);
 tabNodes()[0].focus();tabNodes()[0].dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',cancelable:true}));assert.equal(w.document.activeElement,tabNodes()[1]);assert.deepEqual(tabNodes().map(el=>el.tabIndex),[-1,0]);assert.equal(content.querySelector('[role=tabpanel]').getAttribute('aria-labelledby'),tabNodes()[1].id);
 tabNodes()[1].dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home',cancelable:true}));assert.equal(w.document.activeElement,tabNodes()[0]);assert.equal(roots(),2);
 assert.equal(content.querySelectorAll('.annotator-card-list .is-reply').length,2);
 const deleteButton=()=>content.querySelector('[data-annotation-id="highlight"] [aria-label="Delete annotation"]');deleteButton().focus();view.show();assert.equal(w.document.activeElement,deleteButton());deleteButton().click();const confirmation=content.querySelector('[aria-label="Confirm annotation deletion"]');assert.equal(w.document.activeElement.textContent,'Cancel');assert.equal(w.document.activeElement.closest('[role=group]'),confirmation);w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));assert.equal(content.querySelector('[aria-label="Confirm annotation deletion"]'),null);assert.equal(w.document.activeElement,deleteButton());assert.equal(state.records.length,5);
 content.querySelectorAll('[role=tab]')[1].click();assert.equal(roots(),1);assert.equal(content.querySelectorAll('.annotator-card-list .is-reply').length,1);
 state.records=state.records.filter(row=>row.id!=='note');view.show();assert.deepEqual(tabs(),['Annotations 3','Page Notes 0']);assert.equal(roots(),0);
 content.querySelectorAll('[role=tab]')[0].click();assert.equal(roots(),3);assert.equal(content.querySelectorAll('.annotator-card-list .is-reply').length,3);
 const search=content.querySelector('input[type=search]');search.focus();search.dispatchEvent(new w.CompositionEvent('compositionstart'));search.value='High';search.dispatchEvent(new w.InputEvent('input',{isComposing:true}));view.show();assert.equal(content.querySelector('input[type=search]'),search);assert.equal(roots(),3);search.value='Highlight';search.dispatchEvent(new w.CompositionEvent('compositionend'));const nextSearch=content.querySelector('input[type=search]');assert.notEqual(nextSearch,search);assert.equal(w.document.activeElement,nextSearch);assert.equal(nextSearch.value,'Highlight');assert.equal(roots(),1);
 search.value='Late old input';search.dispatchEvent(new w.Event('input'));assert.equal(content.querySelector('input[type=search]').value,'Highlight');

 }finally{h.dispose();}
});

test('reader dark appearance command respects system theme and preserves numeric and unrelated preferences',async()=>{
 const h=host();try{h.plugin.data={reader:{readingMode:'pagination',fontSize:135,theme:'system',brightness:145,contrast:85,sepia:12},opaque:'keep'};await h.plugin.onload();const command=h.plugin.commands.find(row=>row.id==='toggle-reader-dark-appearance');assert.ok(command);command.callback();await h.plugin.persistQueue;assert.equal(h.plugin.reader.theme,'dark');assert.equal(h.plugin.data.reader.brightness,145);assert.equal(h.plugin.data.reader.fontSize,135);assert.equal(h.plugin.data.opaque,'keep');command.callback();await h.plugin.persistQueue;assert.equal(h.plugin.reader.theme,'light');h.plugin.reader.theme='system';h.dom.window.document.body.classList.add('theme-dark');command.callback();await h.plugin.persistQueue;assert.equal(h.plugin.reader.theme,'light');
 }finally{h.dispose();}
});

test('native editor scope handles save/cancel before a host capture keymap while preserving IME and focus boundaries',async()=>{
 const h=await draftHost();try{const w=h.dom.window,proto=w.HTMLElement.prototype;proto.empty=function(){this.replaceChildren();};proto.addClass=function(...names){this.classList.add(...names);};proto.setText=function(text){this.textContent=text;};proto.createEl=function(tag,options={}){const el=w.document.createElement(tag);if(options.text)el.textContent=options.text;if(options.cls)el.className=options.cls;for(const[k,v]of Object.entries(options.attr||{}))el.setAttribute(k,v);for(const key of ['type','placeholder','value'])if(options[key])el[key]=options[key];this.append(el);return el;};proto.createDiv=function(options){return this.createEl('div',options);};proto.createSpan=function(options){return this.createEl('span',options);}; Object.getPrototypeOf(proto).setCssStyles = function (styles) { Object.assign(this.style, styles); };h.plugin.editAnnotation(h.file.path,h.row);const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();await Promise.resolve();let saves=0,cancels=0,root=0;h.plugin.save=async()=>{saves++;};h.plugin.cancelEdit=()=>{cancels++;};
 const route=event=>{const handler=view.scope.handlers.find(handler=>handler.key===event.key);if(handler?.func(event)!==false)root++;event.preventDefault();event.stopPropagation();};w.addEventListener('keydown',route,true);const key=(target,options)=>target.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,...options})),editor=content.querySelector('textarea'),tags=content.querySelector('[aria-label="Annotation tags"]');
 key(editor,{key:'Enter',ctrlKey:true});assert.equal(saves,1,'scope saves before the simulated host prevents target delivery');key(editor,{key:'Enter',metaKey:true});assert.equal(saves,2);key(tags,{key:'Enter',ctrlKey:true});assert.equal(saves,3);assert.equal(root,0);editor.dispatchEvent(new w.CompositionEvent('compositionstart'));key(editor,{key:'Enter',ctrlKey:true,isComposing:true});key(editor,{key:'Escape'});assert.equal(saves,3);assert.equal(cancels,0);assert.equal(root,0);editor.dispatchEvent(new w.CompositionEvent('compositionend'));key(editor,{key:'Escape'});assert.equal(cancels,1);h.plugin.busy=true;key(editor,{key:'Enter',ctrlKey:true});assert.equal(saves,3);h.plugin.busy=false;key(w.document.body,{key:'Enter',ctrlKey:true});assert.equal(root,1,'outside fields still use host bindings');w.removeEventListener('keydown',route,true);await view.onClose();
 }finally{h.dispose();}
});


test('default annotation opening converts only the owning Markdown leaf without duplicate tabs',async()=>{
 const h=host();try{
 const source=h.add('Auto.pdf'),note=h.add('Auto.md','Retained prose',{'annotation-target':'Auto.pdf'}),opened=[];await h.plugin.onload();h.plugin.autoOpen=true;
 const leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async file=>{opened.push(file);leaf.view={file};}},view=new MarkdownView(leaf);view.file=note;leaf.view=view;h.app.workspace.getMostRecentLeaf=()=>leaf;
 h.events.get('file-open')(note);h.events.get('file-open')(note);for(let i=0;i<20;i++)await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(opened,[source]);assert.equal(h.opened.length,0);assert.deepEqual(h.plugin.leafCollections.get(leaf),{source:source.path,note:note.path});assert.equal(h.contents.get(note.path),'Retained prose');
 leaf.view=new MarkdownView(leaf);leaf.view.file=h.add('Other.md');h.events.get('file-open')(note);await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(opened,[source]);
 h.plugin.autoOpen=false;leaf.view=new MarkdownView(leaf);leaf.view.file=note;h.app.workspace.getActiveFile=()=>note;h.plugin.commands.find(command=>command.id==='toggle-annotation-mode').callback();for(let i=0;i<20;i++)await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(opened,[source,source]);assert.equal(h.opened.length,0,'explicit toggle also retains its Markdown tab');
 }finally{h.dispose();}
});

test('default annotation preparation cannot replace a Markdown leaf navigated elsewhere',async()=>{
 const h=host();try{
 const note=h.add('Slow auto.md','Retained prose',{'annotation-target':'https://example.org/auto.pdf'}),opened=[];await h.plugin.onload();h.plugin.autoOpen=true;
 const leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async file=>opened.push(file)},view=new MarkdownView(leaf);view.file=note;leaf.view=view;h.app.workspace.getMostRecentLeaf=()=>leaf;
 let release,started;const begun=new Promise(resolve=>started=resolve);globalThis.__annotatorTestRequest=async()=>{started();return new Promise(resolve=>release=resolve);};
 h.events.get('file-open')(note);await begun;const replacement=new MarkdownView(leaf);replacement.file=h.add('New document.md');leaf.view=replacement;release({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer});for(let i=0;i<20;i++)await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(opened,[]);assert.equal(h.opened.length,0);assert.equal(leaf.view,replacement);assert.equal(h.contents.get(note.path),'Retained prose');
 }finally{h.dispose();}
});

function markdownLeaf(h,note,opens=[]){
 const leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async(file,options)=>{opens.push({file,options});leaf.view={file};},setViewState:async state=>{const view=new MarkdownView(leaf);view.file=h.files.get(state.state.file);leaf.view=view;h.events.get('file-open')?.(view.file);}},view=new MarkdownView(leaf);view.file=note;leaf.view=view;return leaf;
}
const settleStartup=async()=>{for(let i=0;i<25;i++)await new Promise(resolve=>setTimeout(resolve,0));};
test('layout restoration converts each indexed Markdown collection in its original pane without activating background panes',async()=>{
 const h=host();try{
 const source=h.add('Shared startup.pdf'),a=h.add('A startup.md','A unchanged',{'annotation-target':source.path}),b=h.add('B startup.md','B unchanged',{'annotation-target':source.path}),ao=[],bo=[],first=markdownLeaf(h,a,ao),second=markdownLeaf(h,b,bo),leaves=[first,second],ready=[];
 h.app.workspace.iterateAllLeaves=fn=>{for(const leaf of leaves)if(fn(leaf))break;};h.app.workspace.getMostRecentLeaf=()=>first;h.app.workspace.onLayoutReady=fn=>ready.push(fn);h.plugin.data={autoOpen:true};await h.plugin.onload();assert.equal(ao.length+bo.length,0);for(const fn of ready)fn();await settleStartup();
 assert.equal(ao.length,1);assert.equal(bo.length,1);assert.equal(ao[0].file,source);assert.equal(ao[0].options.active,true);assert.equal(bo[0].options.active,false);assert.equal(h.opened.length,0);assert.deepEqual(h.plugin.leafCollections.get(first),{source:source.path,note:a.path});assert.deepEqual(h.plugin.leafCollections.get(second),{source:source.path,note:b.path});assert.equal(h.contents.get(a.path),'A unchanged');assert.equal(h.contents.get(b.path),'B unchanged');
 }finally{h.dispose();}
});
test('unindexed startup notes retry only while owned and settle ordinary notes before later edits',async()=>{
 const h=host();try{
 const source=h.add('Late.pdf'),late=h.add('Late.md','Late unchanged'),ordinary=h.add('Ordinary.md','Ordinary unchanged'),gone=h.add('Gone.md','Gone unchanged'),lo=[],oo=[],go=[],leaf=markdownLeaf(h,late,lo),other=markdownLeaf(h,ordinary,oo),removed=markdownLeaf(h,gone,go);let leaves=[leaf,other,removed];h.metadata.delete(late.path);h.metadata.delete(ordinary.path);h.metadata.delete(gone.path);h.app.workspace.iterateAllLeaves=fn=>{for(const leaf of leaves)if(fn(leaf))break;};h.app.workspace.getMostRecentLeaf=()=>leaf;h.plugin.data={autoOpen:true};await h.plugin.onload();assert.equal(h.plugin.pendingMarkdownNotes.size,3);
 leaves=[leaf,other];h.metadata.set(late.path,{frontmatter:{'annotation-target':source.path}});h.events.get('metadata:changed')(late);h.metadata.set(ordinary.path,{frontmatter:{}});h.events.get('metadata:changed')(ordinary);await settleStartup();assert.equal(lo.length,1);assert.equal(oo.length+go.length,0);assert.equal(h.plugin.pendingMarkdownNotes.size,0);
 h.metadata.set(ordinary.path,{frontmatter:{'annotation-target':source.path}});h.events.get('metadata:changed')(ordinary);h.events.get('metadata:resolved')();await settleStartup();assert.equal(oo.length,0,'later ordinary-note edits must not trigger an unexpected reader conversion');assert.equal(h.contents.get(late.path),'Late unchanged');
 }finally{h.dispose();}
});
test('delayed Dataview startup resolves pending collection targets without a new file-open event',async()=>{
 const h=host();try{
 const source=h.add('Inline.pdf'),note=h.add('Inline.md','Inline unchanged'),opened=[],leaf=markdownLeaf(h,note,opened),dataview={api:undefined};h.app.plugins.getPlugin=id=>id==='dataview'?dataview:null;h.app.workspace.iterateAllLeaves=fn=>fn(leaf);h.app.workspace.getMostRecentLeaf=()=>leaf;h.plugin.data={autoOpen:true};await h.plugin.onload();assert.equal(h.plugin.pendingMarkdownNotes.size,1);
 dataview.api={page:()=>({'annotation-target':source.path})};h.plugin.retryPendingMarkdown();await settleStartup();assert.equal(opened.length,1);assert.equal(h.plugin.pendingMarkdownNotes.size,0);assert.equal(h.contents.get(note.path),'Inline unchanged');
 }finally{h.dispose();}
});
test('explicit Markdown mode survives file events, indexing and retries until explicitly toggled back',async()=>{
 const h=host();try{
 const source=h.add('Plain.pdf'),note=h.add('Plain.md','Plain unchanged',{'annotation-target':source.path}),opened=[],leaf=markdownLeaf(h,note,opened);h.app.workspace.iterateAllLeaves=fn=>fn(leaf);h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.getActiveFile=()=>note;await h.plugin.onload();h.plugin.autoOpen=true;await h.plugin.openPlainNote(note,leaf);
 h.events.get('file-open')(note);h.events.get('metadata:changed')(note);h.events.get('metadata:resolved')();h.plugin.retryPendingMarkdown();await settleStartup();assert.equal(opened.length,0);h.plugin.commands.find(command=>command.id==='toggle-annotation-mode').callback();await settleStartup();assert.equal(opened.length,1);assert.equal(h.contents.get(note.path),'Plain unchanged');
 }finally{h.dispose();}
});
test('default source preparation finishes in the background if focus moves to another pane',async()=>{
 const h=host();try{
 const note=h.add('Focus.md','Focus unchanged',{'annotation-target':'https://example.org/focus.pdf'}),opened=[],leaf=markdownLeaf(h,note,opened);let recent=leaf;h.app.workspace.getMostRecentLeaf=()=>recent;await h.plugin.onload();h.plugin.autoOpen=true;let release,started;const begun=new Promise(resolve=>started=resolve);globalThis.__annotatorTestRequest=async()=>{started();return new Promise(resolve=>release=resolve);};h.events.get('file-open')(note);await begun;recent=markdownLeaf(h,h.add('Another pane.md'));release({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer});await settleStartup();assert.equal(opened.length,1);assert.equal(opened[0].options.active,false);assert.equal(h.contents.get(note.path),'Focus unchanged');
 }finally{h.dispose();}
});

test('layout traversal visits all panes before pruning collection choices',async()=>{
 const h=host();try{const first={},second={},closed={},one={source:'shared.epub',note:'One.md'},two={source:'shared.epub',note:'Two.md'};h.app.workspace.iterateAllLeaves=fn=>{for(const leaf of [first,second])if(fn(leaf))break;};await h.plugin.onload();h.plugin.leafCollections.set(first,one);h.plugin.leafCollections.set(second,two);h.plugin.leafCollections.set(closed,one);h.events.get('layout-change')();assert.deepEqual(h.plugin.leafCollections.get(second),two);assert.deepEqual(h.plugin.leafCollections.get(first),one);assert.equal(h.plugin.leafCollections.has(closed),false);}finally{h.dispose();}
});

test('simultaneous video openings preserve each destination while deduplicating the same pane',async()=>{
 const h=host();try{const note=h.add('Shared video.md','Unchanged video note',{'annotation-target':'https://youtu.be/M7lc1UVf-VE','annotation-target-type':'video'});await h.plugin.onload();const calls=[],releases=[];const leaf=()=>({view:{},setViewState:async state=>{calls.push(state);await new Promise(resolve=>releases.push(resolve));}}),first=leaf(),second=leaf();const a=h.plugin.openNoteTarget(note,undefined,false,first),duplicate=h.plugin.openNoteTarget(note,undefined,false,first),b=h.plugin.openNoteTarget(note,undefined,false,second);await new Promise(resolve=>setTimeout(resolve,0));const count=calls.length;releases.forEach(resolve=>resolve());await Promise.all([a,duplicate,b]);assert.equal(count,2,'one opening for each of the two panes');assert.equal(h.contents.get(note.path),'Unchanged video note');}finally{h.dispose();}
});

test('failed-source recovery can retry a failed Markdown transition and retain explicit mode through indexing',async()=>{
 const h=host();try{const factories=new Map();h.plugin.manifest={id:'obsidian-annotator'};h.plugin.registerView=(type,factory)=>factories.set(type,factory);h.plugin.data={autoOpen:true};const note=h.add('Unavailable remote.md','Retained annotation prose',{'annotation-target':'https://example.org/unavailable.pdf'});let requests=0;globalThis.__annotatorTestRequest=async()=>{requests++;return {status:404};};await h.plugin.onload();let blocked=true;const leaf={app:h.app,contentEl:document.createElement('div'),setViewState:async state=>{if(blocked)throw new Error('Markdown transition blocked');const view=new MarkdownView(leaf);view.file=note;leaf.view=view;h.events.get('file-open')(note);}};h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};const view=factories.get('pdf-annotator')(leaf);leaf.view=view;view.file=note;await view.onLoadFile(note);await settleStartup();assert.equal(requests,1);const button=[...leaf.contentEl.querySelectorAll('button')].find(el=>el.textContent==='Open Markdown');button.click();await settleStartup();assert.match(leaf.contentEl.textContent,/Markdown transition blocked/);assert.equal(button.disabled,false);blocked=false;button.click();await settleStartup();assert.ok(leaf.view instanceof MarkdownView);h.events.get('metadata:changed')(note);h.events.get('metadata:resolved')();h.plugin.retryPendingMarkdown();await settleStartup();assert.equal(requests,1,'explicit recovery must not restart the failed download');assert.equal(h.contents.get(note.path),'Retained annotation prose');}finally{h.dispose();}
});

test('Markdown previews isolate out-of-order renders and preserve literal comments after renderer failure',async()=>{
 const h=await draftHost(),originalRender=MarkdownRenderer.render;try{
 const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...names){this.classList.add(...names);};p.setText=function(text){this.textContent=text;};p.createEl=function(tag,o={}){const el=w.document.createElement(tag);if(o.text)el.textContent=o.text;if(o.cls)el.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))el.setAttribute(k,v);this.append(el);return el;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const pending=[];MarkdownRenderer.render=async(_app,text,element,path,component)=>{if(!element.classList.contains('annotator-preview-body'))return;await new Promise((resolve,reject)=>pending.push({text,element,path,component,finish(){element.textContent='Rendered '+text;resolve();},fail(){reject(new Error('Renderer failed'));}}));};
 h.plugin.editAnnotation(h.file.path,h.row);const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();const preview=[...content.querySelectorAll('button')].find(el=>el.textContent==='Preview');h.plugin.comment='First';preview.click();h.plugin.comment='Second';preview.click();assert.notEqual(pending[0].element,pending[1].element);assert.notEqual(pending[0].component,pending[1].component);assert.equal(pending[0].path,h.note.path);pending[1].finish();pending[0].finish();await settleStartup();assert.equal(content.querySelector('.annotator-comment-preview').textContent,'Rendered Second');const commentEditor=content.querySelector('textarea');commentEditor.value='Edited after preview';commentEditor.dispatchEvent(new w.Event('input'));assert.equal(content.querySelector('.annotator-comment-preview').textContent,'');
 h.plugin.comment='<img src=x> Literal fallback';preview.click();pending[2].fail();await settleStartup();assert.equal(content.querySelector('.annotator-comment-preview').textContent,'<img src=x> Literal fallback');assert.equal(content.querySelector('.annotator-comment-preview img'),null);content.querySelector('button[aria-label="Bold"]').click();assert.equal(content.querySelector('.annotator-comment-preview').textContent,'');h.plugin.comment='Closed';preview.click();await view.onClose();pending[3].fail();await settleStartup();assert.equal(content.textContent,'');h.plugin.cancelEdit();MarkdownRenderer.render=async()=>{throw new Error('Card renderer failed');};await view.onOpen();await settleStartup();assert.equal(content.querySelector('.annotator-card-comment').textContent,'Original comment');await view.onClose();assert.equal(h.contents.get(h.note.path),h.raw);
 }finally{MarkdownRenderer.render=originalRender;h.dispose();}
});

test('a note replaced or retargeted during a pending read cannot populate the old collection',async()=>{
 for(const mode of ['replace','retarget','association']){const h=await draftHost();try{let finish;h.app.vault.read=()=>new Promise(resolve=>finish=resolve);const pending=h.plugin.loadNote(h.file.path);if(mode==='replace')h.add(h.note.path,'Replacement note bytes',{'annotation-target':h.file.path});else if(mode==='retarget')h.metadata.set(h.note.path,{frontmatter:{'annotation-target':'Different.pdf'}});else {const other=h.add('Other collection.md','Other note bytes',{'annotation-target':h.file.path});h.plugin.associations[h.file.path]=other.path;}const before=h.contents.get(h.note.path);finish(h.raw);await pending;const state=h.plugin.notes.get(h.file.path);assert.match(state.error,/changed|replaced|target/i);assert.equal(state.records.length,0);assert.equal(state.note,null);await assert.rejects(h.plugin.ensureNote(h.file.path),/changed|replaced|target/i);assert.equal(h.contents.get(h.note.path),before);}finally{h.dispose();}}
});

test('sidebar retry recovers a failed collection read while preserving unfinished editor fields',async()=>{
 const h=await draftHost();try{const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...names){this.classList.add(...names);};p.setText=function(text){this.textContent=text;};p.createEl=function(tag,o={}){const el=w.document.createElement(tag);if(o.text)el.textContent=o.text;if(o.cls)el.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))el.setAttribute(k,v);this.append(el);return el;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };h.plugin.editAnnotation(h.file.path,h.row);h.plugin.updateComment('Keep unfinished comment');h.plugin.updateTags(['unfinished']);const before=h.contents.get(h.note.path),read=h.app.vault.read;h.app.vault.read=async()=>{throw new Error('Temporary vault read failure');};await h.plugin.loadNote(h.file.path);const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);h.app.workspace.getLeavesOfType=type=>type==='annotator-sidebar'?[{view}]:[];view.show();assert.match(content.querySelector('[role=status]').textContent,/Temporary vault read failure/);const retry=[...content.querySelectorAll('button')].find(el=>el.textContent==='Retry loading annotations');h.app.vault.read=read;retry.click();await settleStartup();assert.equal(h.plugin.notes.get(h.file.path).error,undefined);assert.equal(content.querySelector('textarea').value,'Keep unfinished comment');assert.equal(content.querySelector('[aria-label="Annotation tags"]').value,'unfinished');assert.ok(!content.textContent.includes('Retry loading annotations'));assert.equal(h.contents.get(h.note.path),before);await view.onClose();}finally{h.dispose();}
});

test('saved-website reading activation reveals mapped disclosure text while source mode uses editor positions',()=>{
 const h=host();try{const doc=h.dom.window.document,root=doc.createElement('div');root.innerHTML='<details><summary>Notes</summary><p>Hidden passage</p></details>';doc.body.append(root);const details=root.querySelector('details'),paragraph=root.querySelector('p'),range=doc.createRange();range.selectNodeContents(paragraph.firstChild);let opened=0,scrolled=0;paragraph.scrollIntoView=()=>{assert.equal(details.open,true);scrolled++;};const adapter=Object.create(SnapshotHost.prototype);adapter.callbacks={open:()=>opened++};adapter.ranges=new Map([['hidden',{start:0,end:14}]]);adapter.readingRanges=()=>[{id:'hidden',range}];adapter.raw='Hidden passage';adapter.md={sourceRanges:()=>[{from:0,to:14}]};adapter.view={getMode:()=> 'preview',setEphemeralState:state=>assert.deepEqual(state,{line:0})};adapter.activate({id:'hidden'});assert.equal(opened,1);assert.equal(scrolled,1);details.open=false;let destination;adapter.view={getMode:()=> 'source',editor:{offsetToPos:value=>({line:0,ch:value}),scrollIntoView:value=>destination=value}};adapter.md={sourceRanges:()=>[{from:10,to:24}]};adapter.activate({id:'hidden'});assert.equal(details.open,false);assert.deepEqual(destination,{from:{line:0,ch:10},to:{line:0,ch:24}});}finally{h.dispose();}
});


test('rendered annotation links route relative to their note with host modifiers and owned cleanup',async()=>{
 const {bindMarkdownLinks,Component,Notice}=await import('./.generated/plugin-boundary.mjs'),dom=new JSDOM('<body><div id="comment"><a class="internal-link" data-href="Referenced#Heading" href="Referenced#Heading"><strong>Open</strong></a><a class="external-link" href="https://example.test">External</a></div></body>'),root=dom.window.document.querySelector('#comment'),component=new Component(),opened=[],app={workspace:{openLinkText:async(...args)=>{opened.push(args);}}};try{
 bindMarkdownLinks(app,root,'Folder/Collection.md',component);const dispatch=(target,type,options={})=>{const event=new dom.window.MouseEvent(type,{bubbles:true,cancelable:true,button:0,...options});target.dispatchEvent(event);return event;},link=root.querySelector('strong');
 assert.equal(dispatch(link,'click').defaultPrevented,true);assert.deepEqual(opened.at(-1),['Referenced#Heading','Folder/Collection.md',false]);dispatch(link,'click',{ctrlKey:true});assert.equal(opened.at(-1)[2],'tab');dispatch(link,'auxclick',{button:1});assert.equal(opened.at(-1)[2],'tab');
 const count=opened.length;assert.equal(dispatch(root.querySelector('.external-link'),'click').defaultPrevented,false);dispatch(link,'auxclick',{button:2});assert.equal(opened.length,count);
 const noticeCount=Notice.messages.length;app.workspace.openLinkText=async()=>{throw Error('Unavailable note');};dispatch(link,'click');await Promise.resolve();assert.match(Notice.messages[noticeCount],/Unavailable note/);
 component.unload();assert.equal(dispatch(link,'click').defaultPrevented,false);assert.equal(root.querySelector('strong').textContent,'Open');
 }finally{component.unload();dom.window.close();}
});

test('annotation link routing leaves embed-owned relative navigation in its source context',async()=>{
 const {bindMarkdownLinks,Component}=await import('./.generated/plugin-boundary.mjs'),dom=new JSDOM('<body><div id="comment"><a class="internal-link" data-href="./Destination#Heading">Collection</a><div class="internal-embed"><a class="internal-link" data-href="./Destination#Heading"><strong>Embedded</strong></a></div></div></body>'),root=dom.window.document.querySelector('#comment'),component=new Component(),opened=[],app={workspace:{openLinkText:async(...args)=>opened.push(args)}};try{
 bindMarkdownLinks(app,root,'QA/Video.md',component);
 const embedded=root.querySelector('.internal-embed a');embedded.addEventListener('click',event=>{event.preventDefault();void app.workspace.openLinkText(embedded.dataset.href,'QA/Nested/Embedded.md',false);});
 const click=target=>target.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true}));click(embedded.querySelector('strong'));assert.deepEqual(opened,[['./Destination#Heading','QA/Nested/Embedded.md',false]],'the parent must not reroute an already handled embed link');
 click(root.querySelector(':scope > a'));assert.deepEqual(opened.at(-1),['./Destination#Heading','QA/Video.md',false]);assert.equal(opened.length,2);
 }finally{component.unload();dom.window.close();}
});


test('captured published intermediate deletion stays one native thread with an unavailable ancestor',async()=>{
 const h=await draftHost();try{
 const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...n){this.classList.add(...n);};p.setText=function(t){this.textContent=t;};p.createEl=function(tag,o={}){const e=w.document.createElement(tag);if(o.text)e.textContent=o.text;if(o.cls)e.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))e.setAttribute(k,v);this.append(e);return e;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const raw=nodeRequire('node:fs').readFileSync(new URL('./fixtures/published-missing-intermediate-reply.md',import.meta.url),'utf8'),state=h.plugin.notes.get(h.file.path);state.records=(await import('./.generated/codec.mjs')).readAll(raw);h.plugin.currentFile=h.file.path;const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();
 const tabs=()=>[...content.querySelectorAll('[role=tab]')].map(x=>x.textContent);assert.deepEqual(tabs(),['Annotations 1','Page Notes 1']);let missing=content.querySelector('[data-missing-annotation-id="nativechildqa"]');assert.ok(missing);assert.match(missing.textContent,/Message not available/);assert.equal(missing.closest('[data-annotation-id]').dataset.annotationId,'nativeparentqa');assert.equal(missing.querySelector('[data-annotation-id]').dataset.annotationId,'nativenestedqa');assert.equal(missing.querySelector(':scope > .annotator-card-actions'),null);
 const nested=state.records.find(x=>x.id==='nativenestedqa');state.records.push({...nested,id:'siblingqa',text:'Other sibling'});view.show();assert.deepEqual(tabs(),['Annotations 1','Page Notes 1']);assert.equal(content.querySelectorAll('[data-missing-annotation-id="nativechildqa"]').length,1);assert.equal(content.querySelector('[data-missing-annotation-id="nativechildqa"]').querySelectorAll('[data-annotation-id]').length,2);state.records=state.records.filter(x=>x.id!=='nativeparentqa');view.show();assert.deepEqual(tabs(),['Annotations 1','Page Notes 1']);assert.equal(content.querySelectorAll('[data-missing-annotation-id="nativeparentqa"]').length,1);missing=content.querySelector('[data-missing-annotation-id="nativechildqa"]');assert.equal(missing.querySelectorAll('[data-annotation-id]').length,2);view.query='Published nested edit';view.show();assert.equal(content.querySelectorAll('[data-missing-annotation-id]').length,0);assert.deepEqual([...content.querySelectorAll('[data-annotation-id]')].map(x=>x.dataset.annotationId),['nativenestedqa']);await view.onClose();
 }finally{h.dispose();}
});

test('thread presentation retains every record through cycles and conflicting ancestry without mutating references',async()=>{
 const {annotationThreads}=await import('./.generated/plugin-boundary.mjs');for(const references of [[['b'],['c'],['a']],[['a'],['a','missing'],['b','missing']],[[],[],['a','b']]]){
 const rows=references.map((refs,i)=>({id:['a','b','c'][i],text:'',tags:[],target:[],references:refs})),before=JSON.stringify(rows),forest=annotationThreads(rows),seen=new Set(),pending=[...forest.roots];while(pending.length){const node=pending.pop();assert.equal(seen.has(node.id),false,'presentation is an acyclic forest');seen.add(node.id);pending.push(...node.children);}for(const row of rows)assert.ok(seen.has(row.id));assert.equal(JSON.stringify(rows),before);
 }
});

test('wide missing-parent threads remain representable without argument-stack overflow',async()=>{
 const {annotationThreads}=await import('./.generated/plugin-boundary.mjs');
 const rows=Array.from({length:150000},(_,i)=>({id:`reply-${i}`,text:'',tags:[],target:[],references:['missing-root']}));
 const forest=annotationThreads(rows);
 assert.equal(forest.roots.length,1);
 assert.equal(forest.roots[0].children.length,rows.length);
 assert.equal(forest.representative(forest.roots[0]),rows[0]);
 assert.equal(forest.root(rows.at(-1).id),forest.roots[0]);
});

test('nested thread rendering preserves depth-first order, missing nodes and exact descendant actions',async()=>{
 const h=await draftHost();try{
 const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...n){this.classList.add(...n);};p.setText=function(t){this.textContent=t;};p.createEl=function(tag,o={}){const e=w.document.createElement(tag);if(o.text)e.textContent=o.text;if(o.cls)e.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))e.setAttribute(k,v);this.append(e);return e;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const state=h.plugin.notes.get(h.file.path),rows=Array.from({length:250},(_,i)=>({id:`depth-${i}`,text:`Comment ${i}`,tags:[],target:[],references:i?[`depth-${i-1}`]:['missing-root']}));
 rows.push({id:'sibling',text:'Sibling',tags:[],target:[],references:['depth-0']});state.records=rows;h.plugin.currentFile=h.file.path;
 const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);let edited;h.plugin.editAnnotation=(_file,row)=>{edited=row;};view.show();
 assert.deepEqual([...content.querySelectorAll('[data-annotation-id]')].map(e=>e.dataset.annotationId),rows.map(r=>r.id));
 assert.equal(content.querySelectorAll('[data-missing-annotation-id]').length,1);
 let card=content.querySelector('[data-annotation-id="depth-249"]');for(let at=248;at>=0;at--){card=card.parentElement;assert.equal(card.dataset.annotationId,`depth-${at}`);}
 const leaf=content.querySelector('[data-annotation-id="depth-249"]');leaf.querySelector('[aria-label="Edit annotation"]').click();assert.equal(edited,rows[249]);
 view.query='Comment 249';view.show();assert.deepEqual([...content.querySelectorAll('[data-annotation-id]')].map(e=>e.dataset.annotationId),['depth-249']);assert.equal(content.querySelectorAll('[data-missing-annotation-id]').length,0);await view.onClose();
 }finally{h.dispose();}
});

test('actual published root deletion retains both descendants in one native missing-root thread',async()=>{
 const {annotationThreads}=await import('./.generated/plugin-boundary.mjs'),{readAll}=await import('./.generated/codec.mjs');
 const source=nodeRequire('node:fs').readFileSync(new URL('./fixtures/published-missing-root-replies.md',import.meta.url),'utf8'),rows=readAll(source),before=JSON.stringify(rows),forest=annotationThreads(rows),missing=forest.nodes.get('nativeparentqa');
 assert.equal(missing.annotation,undefined);assert.equal(missing.parent,undefined);assert.deepEqual(missing.children.map(x=>x.id),['nativechildqa']);assert.deepEqual(missing.children[0].children.map(x=>x.id),['nativenestedqa']);
 assert.deepEqual(forest.roots.map(x=>x.id),['unrelatedqa','nativesecondqa','nativeparentqa']);
 for(const id of ['nativechildqa','nativenestedqa'])assert.equal(forest.root(id),missing);
 assert.deepEqual(rows.find(x=>x.id==='nativenestedqa').references,['nativeparentqa','nativechildqa']);assert.equal(JSON.stringify(rows),before);
});

test('reply toggles count real descendants, retain focus and state, and search reveals collapsed replies',async()=>{
 const h=await draftHost();try{
 const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...n){this.classList.add(...n);};p.setText=function(t){this.textContent=t;};p.createEl=function(tag,o={}){const e=w.document.createElement(tag);if(o.text)e.textContent=o.text;if(o.cls)e.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))e.setAttribute(k,v);this.append(e);return e;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const raw=nodeRequire('node:fs').readFileSync(new URL('./fixtures/published-missing-intermediate-reply.md',import.meta.url),'utf8'),state=h.plugin.notes.get(h.file.path);state.records=(await import('./.generated/codec.mjs')).readAll(raw);const before=JSON.stringify(state.records);h.plugin.currentFile=h.file.path;
 const content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();
 const rootToggle=()=>content.querySelector('[data-annotation-id="nativeparentqa"] > .annotator-reply-toggle');let toggle=rootToggle();assert.equal(toggle.textContent,'Hide replies (1)');assert.equal(toggle.getAttribute('aria-expanded'),'true');toggle.focus();toggle.click();assert.equal(content.querySelector('[data-annotation-id="nativenestedqa"]'),null);assert.equal(content.querySelector('[data-missing-annotation-id]'),null);assert.equal(rootToggle().textContent,'Show replies (1)');assert.equal(w.document.activeElement,rootToggle());
 view.show();assert.equal(rootToggle().getAttribute('aria-expanded'),'false');toggle.click();assert.equal(rootToggle().getAttribute('aria-expanded'),'false','detached controls cannot change current state');
 view.query='Published nested edit';view.show();assert.deepEqual([...content.querySelectorAll('[data-annotation-id]')].map(e=>e.dataset.annotationId),['nativenestedqa']);assert.equal(content.querySelector('.annotator-reply-toggle'),null);
 view.query='';view.show();assert.equal(rootToggle().getAttribute('aria-expanded'),'false');rootToggle().click();assert.ok(content.querySelector('[data-annotation-id="nativenestedqa"]'));const missing=content.querySelector('[data-missing-annotation-id="nativechildqa"] > .annotator-reply-toggle');assert.equal(missing.textContent,'Hide replies (1)');missing.click();assert.equal(content.querySelector('[data-annotation-id="nativenestedqa"]'),null);
 h.plugin.editAnnotation(h.file.path,state.records.find(row=>row.id==='nativenestedqa'));view.show();assert.equal(rootToggle().getAttribute('aria-expanded'),'true');assert.ok(content.querySelector('[data-annotation-id="nativenestedqa"]'));
 assert.equal(JSON.stringify(state.records),before);await view.onClose();
 }finally{h.dispose();}
});

test('startup refuses malformed disk settings before host fallback can discard interrupted writes',async()=>{
 for(const id of ['obsidian-annotator'])for(const raw of ['{"nativeSettingsVersion":1,"nativeDrafts":[','{"epubSettings":']){
  const h=host();try{
   h.plugin.manifest={id};const path=`.obsidian/plugins/${id}/data.json`;h.add(path,raw);h.add('Annotations.md','Keep every annotation byte.');let loads=0,registrations=0;h.plugin.loadData=async()=>{loads++;return null;};h.plugin.registerView=()=>{registrations++;};
   await assert.rejects(h.plugin.onload(),/settings.*invalid JSON/i);
   assert.equal(loads,0);assert.equal(registrations,0);assert.equal(h.plugin.writes.length,0);assert.equal(h.contents.get(path),raw);assert.equal(h.contents.get('Annotations.md'),'Keep every annotation byte.');
  }finally{h.dispose();}
 }
});

test('original-ID interrupted checkpoint prevents view registration and preference writes',async()=>{
 for(const checkpoint of ['{"version":1,"plugin":"obsidian-annotator","files":','{"version":2}']){
  const h=host();try{
   h.plugin.manifest={id:'obsidian-annotator'};const dataPath='.obsidian/plugins/obsidian-annotator/data.json',backupPath='.obsidian/plugins/obsidian-annotator/native-upgrade-backup-v1.json',raw='{ "epubSettings":{"fontSize":125},"opaqueRecoveryQa":{"keep":true}}\r\n';h.add(dataPath,raw);h.plugin.data=JSON.parse(raw);h.add(backupPath,checkpoint);let views=0;h.plugin.registerView=()=>{views++;};
   await assert.rejects(h.plugin.onload());assert.equal(views,0);assert.equal(h.plugin.writes.length,0);assert.equal(h.contents.get(dataPath),raw);assert.equal(h.contents.get(backupPath),checkpoint);
  }finally{h.dispose();}
 }
});

test('settings persistence detects a host save that resolves without writing and retains state for retry',async()=>{
 const h=host();try{await h.plugin.onload();await h.plugin.savePreferences();const path='.obsidian/plugins/obsidian-annotator/data.json',before=h.contents.get(path),save=h.plugin.saveData.bind(h.plugin);h.plugin.reader.fontSize=135;h.plugin.saveData=async()=>{};
 await assert.rejects(h.plugin.savePreferences(),/not verified/);assert.equal(h.contents.get(path),before);assert.equal(h.plugin.reader.fontSize,135);h.plugin.saveData=save;await h.plugin.savePreferences();assert.equal(JSON.parse(h.contents.get(path)).reader.fontSize,135);
 }finally{h.dispose();}
});

test('settings readback catches swallowed adapter failures, truncated writes and replaced JSON, then allows retry',async()=>{
 for(const id of ['obsidian-annotator'])for(const mode of ['throw','truncate','replace']){
  const h=host();try{h.plugin.manifest={id};await h.plugin.onload();await h.plugin.savePreferences();const path=`.obsidian/plugins/${id}/data.json`,before=h.contents.get(path),writer=h.app.vault.adapter.write;h.add('Keep.md','Unchanged annotation prose.');h.plugin.reader.fontSize=145;
   h.app.vault.adapter.write=async(p,raw)=>{if(p!==path)return writer(p,raw);if(mode==='throw')throw Error('Disk full');return writer(p,mode==='truncate'?raw.slice(0,-1):'{"other":true}');};
   await assert.rejects(h.plugin.savePreferences(),/not verified/);assert.equal(h.plugin.reader.fontSize,145);if(mode==='throw')assert.equal(h.contents.get(path),before);assert.equal(h.contents.get('Keep.md'),'Unchanged annotation prose.');h.app.vault.adapter.write=writer;await h.plugin.savePreferences();assert.equal(JSON.parse(h.contents.get(path)).reader.fontSize,145);
  }finally{h.dispose();}
 }
});

test('settings readback accepts the requested JSON values with different whitespace',async()=>{
 const h=host();try{await h.plugin.onload();const writer=h.app.vault.adapter.write;h.app.vault.adapter.write=async(path,raw)=>writer(path,JSON.stringify(JSON.parse(raw)));await h.plugin.savePreferences();assert.equal(JSON.parse(h.contents.get('.obsidian/plugins/obsidian-annotator/data.json')).nativeSettingsVersion,1);}finally{h.dispose();}
});

test('startup adopts the validated disk snapshot without a second host read',async()=>{
 const h=host();try{const path='.obsidian/plugins/obsidian-annotator/data.json',raw=JSON.stringify({reader:{fontSize:137},opaqueSnapshot:{keep:true}});h.add(path,raw);let loads=0;h.plugin.loadData=async()=>{loads++;return undefined;};await h.plugin.onload();assert.equal(loads,0);assert.equal(h.plugin.reader.fontSize,137);await h.plugin.savePreferences();assert.deepEqual(JSON.parse(h.contents.get(path)).opaqueSnapshot,{keep:true});}finally{h.dispose();}
});

test('settings and original-ID checkpoints follow the host-provided plugin directory',async()=>{
 for(const id of ['obsidian-annotator']){
  const h=host();try{const dir='.obsidian/plugins/Host provided folder',path=dir+'/data.json',raw='{ "reader":{"fontSize":141},"opaqueDirectory":{"keep":true}}\r\n';h.plugin.manifest={id,dir};h.add(path,raw);h.plugin.loadData=async()=>JSON.parse(raw);await h.plugin.onload();assert.equal(h.plugin.reader.fontSize,141);h.plugin.reader.fontSize=142;await h.plugin.savePreferences();assert.equal(JSON.parse(h.contents.get(path)).reader.fontSize,142);assert.deepEqual(JSON.parse(h.contents.get(path)).opaqueDirectory,{keep:true});assert.equal(h.contents.has(`.obsidian/plugins/${id}/data.json`),false);
   if(id==='obsidian-annotator'){const backup=JSON.parse(h.contents.get(dir+'/native-upgrade-backup-v1.json'));assert.equal(backup.files[path],raw);assert.equal(h.contents.has('.obsidian/plugins/obsidian-annotator/native-upgrade-backup-v1.json'),false);}
  }finally{h.dispose();}
 }
});

function controlSidebar(h){
 const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...names){this.classList.add(...names);};p.setText=function(text){this.textContent=text;};p.createEl=function(tag,o={}){const e=w.document.createElement(tag);if(o.text)e.textContent=o.text;if(o.cls)e.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))e.setAttribute(k,v);this.append(e);return e;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const content=w.document.createElement('div');w.document.body.append(content);h.plugin.currentFile=h.file.path;return{content,view:new AnnotationView({contentEl:content,app:h.app},h.plugin)};
}
test('retired sidebar cards and deletion confirmations cannot act after replacement or collection change',async()=>{
 const h=await draftHost();try{const {content,view}=controlSidebar(h);view.show();let edited=0,deleted=0,opened=0,replied=0,copied=0,toggled=0;h.plugin.editAnnotation=()=>edited++;h.plugin.deleteSelected=async()=>deleted++;h.plugin.openAnnotation=()=>opened++;h.plugin.newNote=()=>replied++;h.plugin.copyAnnotationLink=async()=>copied++;h.plugin.toggleHighlights=()=>toggled++;
 const old={edit:content.querySelector('[aria-label="Edit annotation"]'),reply:content.querySelector('[aria-label="Reply to annotation"]'),link:content.querySelector('[aria-label="Copy annotation link"]'),quote:content.querySelector('[aria-label="Go to highlighted passage"]'),toggle:content.querySelector('[aria-label="Hide highlights"]'),tag:content.querySelector('.annotator-card-tags button'),sort:content.querySelector('[aria-label="Sort annotations"]')};content.querySelector('[aria-label="Delete annotation"]').click();const confirm=[...content.querySelectorAll('button')].find(e=>e.textContent==='Delete');view.show();confirm.click();for(const el of [old.edit,old.reply,old.link,old.quote,old.toggle,old.tag])el.click();old.sort.value='newest';old.sort.dispatchEvent(new h.dom.window.Event('change'));assert.deepEqual({edited,deleted,opened,replied,copied,toggled},{edited:0,deleted:0,opened:0,replied:0,copied:0,toggled:0});assert.equal(view.query,'');assert.equal(view.sort,'location');
 const liveEdit=content.querySelector('[aria-label="Edit annotation"]');h.plugin.currentFile='other.pdf';liveEdit.click();assert.equal(edited,0,'even a connected control belongs to its original collection');h.plugin.currentFile=h.file.path;liveEdit.click();assert.equal(edited,1,'current card actions remain available');content.querySelector('[aria-label="Delete annotation"]').click();[...content.querySelectorAll('button')].find(e=>e.textContent==='Delete').click();assert.equal(deleted,1);assert.equal(edited,2);await view.onClose();assert.equal(h.contents.get(h.note.path),h.raw);
 }finally{h.dispose();}
});
test('retired sidebar editor controls cannot change, save or cancel a newer draft session',async()=>{
 const h=await draftHost();try{h.plugin.editAnnotation(h.file.path,h.row);const {content,view}=controlSidebar(h);view.show();const oldEditor=content.querySelector('textarea'),oldTags=content.querySelector('[aria-label="Annotation tags"]'),oldButtons=[...content.querySelectorAll('.annotator-editor-card button')];await h.plugin.beginCapture({file:h.file.path,exact:'New passage',revision:'new'},'annotate');h.plugin.updateComment('Keep this newer draft');h.plugin.updateTags(['newer']);const id=h.plugin.activeDraftId;view.show();let saves=0,compares=0;h.plugin.save=async()=>saves++;h.plugin.compareDraft=async()=>compares++;
 oldEditor.value='Stale comment';oldEditor.dispatchEvent(new h.dom.window.Event('input'));oldTags.value='stale';oldTags.dispatchEvent(new h.dom.window.Event('input'));for(const button of oldButtons)button.click();oldEditor.dispatchEvent(new h.dom.window.CompositionEvent('compositionstart'));assert.equal(view.composing,'');assert.equal(saves,0);assert.equal(compares,0);assert.equal(h.plugin.activeDraftId,id);assert.equal(h.plugin.comment,'Keep this newer draft');assert.deepEqual(h.plugin.tags,['newer']);assert.equal(h.plugin.editMode,true);assert.equal(h.contents.get(h.note.path),h.raw);
 const current=content.querySelector('textarea');current.value='Current typing';current.dispatchEvent(new h.dom.window.Event('input'));assert.equal(h.plugin.comment,'Current typing');[...content.querySelectorAll('.annotator-editor-card button')].find(e=>e.textContent==='Save annotation').click();assert.equal(saves,1);await view.onClose();
 }finally{h.dispose();}
});
test('sidebar passage keyboard navigation ignores IME and modified shortcuts while plain Enter and Space still navigate',async()=>{
 const h=await draftHost();try{const {content,view}=controlSidebar(h);view.show();let opened=0;h.plugin.openAnnotation=()=>opened++;const quote=content.querySelector('[aria-label="Go to highlighted passage"]'),w=h.dom.window;
 for(const options of [{isComposing:true},{keyCode:229},{altKey:true},{ctrlKey:true},{metaKey:true},{shiftKey:true}])for(const key of ['Enter',' '])quote.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));assert.equal(opened,0);for(const key of ['Enter',' ']){const event=new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});quote.dispatchEvent(event);assert.equal(event.defaultPrevented,true);}assert.equal(opened,2);await view.onClose();quote.click();assert.equal(opened,2);
 }finally{h.dispose();}
});
test('a note cannot make the reader fetch or read outside the vault without being allowed; the answer is remembered',async()=>{
 const h=host(),url='https://example.org/paper.pdf',other='https://example.org/second.pdf',elsewhere='https://other.example/third.pdf';
 const note=h.add('Remote.md','Original annotation note',{'annotation-target':url}),second=h.add('Second.md','x',{'annotation-target':other}),third=h.add('Third.md','x',{'annotation-target':elsewhere});
 let requests=0;const asked=[];globalThis.__annotatorTestRequest=async()=>{requests++;return {status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer};};
 try{await h.plugin.onload();
  // Declined: nothing is requested, nothing is written, and the note is unchanged.
  h.plugin.sourceApproval=async(address,kind)=>{asked.push([address,kind]);return 'no';};
  await assert.rejects(h.plugin.openNoteTarget(note),/was not allowed/);assert.equal(requests,0);assert.deepEqual(asked,[[url,'pdf']]);
  {const since=Notice.messages.length,before=asked.length;await h.plugin.openNoteTarget(note).catch(error=>h.plugin.fail(error));assert.match(lastNotice(Notice,since),/^Not opened: /,'said without "Error: "');asked.length=before;}assert.equal(h.opened.length,0);assert.equal(h.contents.get(note.path),'Original annotation note');
  assert.equal([...h.files.keys()].some(path=>path.startsWith('Annotator sources/')),false);
  // Allowed once: fetched, and not asked about again.
  h.plugin.sourceApproval=async address=>{asked.push([address]);return 'yes';};
  await h.plugin.openNoteTarget(note);assert.equal(requests,1);assert.equal(asked.length,2);await h.plugin.persistQueue;// A yes to copy is kept apart from a yes to read where it is (copy:…): a copy needs its own answer.
  assert.ok(h.plugin.data.approvedSources.includes(`copy:${url}`));
  // Another address on the same site is a new question; "always from this site" answers it for the whole site.
  h.plugin.sourceApproval=async address=>{asked.push([address]);return 'always';};
  await h.plugin.openNoteTarget(second);assert.equal(asked.length,3);assert.ok(h.plugin.data.approvedSources.includes('copy:origin:https://example.org'));
  // A different site is still asked about.
  h.plugin.sourceApproval=async address=>{asked.push([address]);return 'no';};
  await assert.rejects(h.plugin.openNoteTarget(third),/was not allowed/);assert.equal(asked.at(-1)[0],elsewhere);assert.equal(requests,2);
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('the library, the search and a plain annotation link show a source where it is already open; an explicit new tab still opens one',async()=>{
 const h=host();try{h.add('paper.pdf');const note=h.add('Paper notes.md','Prose\n',{'annotation-target':'paper.pdf'});await h.plugin.onload();
  const made=[],used=[];h.app.workspace.getLeaf=()=>{const leaf={openFile:async file=>{leaf.view={file};used.push(leaf);}};made.push(leaf);return leaf;};h.app.workspace.iterateAllLeaves=fn=>{for(const leaf of made)fn(leaf);};
  await h.plugin.openSource(note);assert.equal(made.length,1);
  // Opening it again from the library or the search shows it in the pane it is already in.
  await h.plugin.openSource(note);assert.equal(made.length,1,'the library reuses the open pane');assert.equal(used.at(-1),made[0]);
  await h.plugin.openNoteTarget(note,undefined,false);assert.equal(made.length,1,'a plain link reuses the open pane');
  // Asking for a tab by name opens another, and a pane that has gone is not reused.
  await h.plugin.openNoteTarget(note,undefined,'tab');assert.equal(made.length,2,'an explicit new tab is still a new tab');
  made.length=0;await h.plugin.openSource(note);assert.equal(made.length,1,'a closed pane is not reused');
 }finally{h.dispose();}
});
test('a source that cannot be fetched says why, and what is true afterwards; nothing is kept from the attempt',async()=>{
 const h=host();try{await h.plugin.onload();
  const attempt=async(url,answer)=>{const note=h.add(`Note ${Math.random()}.md`,'Body',{'annotation-target':url});globalThis.__annotatorTestRequest=answer;try{await h.plugin.openNoteTarget(note);return 'opened';}catch(error){return String(error.message||error);}};
  assert.match(await attempt('https://example.org/missing.pdf',async()=>({status:404,arrayBuffer:new ArrayBuffer(0)})),/The source's server answered 404 \(not found\)\. Nothing was downloaded\./);
  assert.match(await attempt('https://example.org/private.pdf',async()=>({status:403,arrayBuffer:new ArrayBuffer(0)})),/answered 403 \(it needs a sign-in the reader does not have\)\. Nothing was downloaded\./);
  assert.match(await attempt('https://example.org/broken.pdf',async()=>({status:502,arrayBuffer:new ArrayBuffer(0)})),/answered 502 \(the server failed\)\. Nothing was downloaded\./);
  assert.match(await attempt('https://nowhere.invalid/a.pdf',async()=>{throw new Error('net::ERR_NAME_NOT_RESOLVED');}),/The source could not be reached \(net::ERR_NAME_NOT_RESOLVED\)\. Check the address and your connection\. Nothing was downloaded\./);
  // What came back is not the kind of file the note asked for.
  assert.match(await attempt('https://example.org/page.pdf',async()=>({status:200,arrayBuffer:new TextEncoder().encode('<html>Sign in</html>').buffer})),/did not return a PDF/);
  assert.deepEqual([...h.files.keys()].filter(path=>path.startsWith('Annotator sources/')),[],'no file was kept from a failed attempt');
  assert.deepEqual(Object.keys(h.plugin.data?.remoteSources||{}),[]);
 }finally{h.dispose();}
});
test('a target that differs from a file only by the kind of space in its name finds that file, when it is the only one; an embed or a link to a place in the file is the file',async()=>{
 const h=host();try{h.app.vault.getFiles=()=>[...h.files.values()];
  const pdf=h.add('Papers/My paper 2024.pdf'),plain=h.add('Papers/Other paper.pdf');h.app.metadataCache.getFirstLinkpathDest=path=>h.files.get(path)||[...h.files.values()].find(file=>file.name===path)||null;
  const note=(path,target)=>h.add(path,'',{'annotation-target':target});
  // Written with ordinary spaces, the file has a no-break space; and the other way round.
  assert.equal(h.plugin.targetKey(note('a.md','Papers/My paper 2024.pdf')),pdf.path);assert.equal(h.plugin.targetKey(note('b.md','[[My paper 2024.pdf]]')),pdf.path);assert.equal(h.plugin.targetKey(note('c.md','Papers/Other paper.pdf')),plain.path);
  // Embeds, places inside the file and Markdown links name the file.
  for(const [name,target] of [['d.md','![[Papers/Other paper.pdf]]'],['e.md','[[Papers/Other paper.pdf#page=3|p. 3]]'],['f.md','[Other](Papers/Other%20paper.pdf)']])assert.equal(h.plugin.targetKey(note(name,target)),plain.path,target);
  // Two files that look alike are not guessed between; a name that fits nothing is nothing.
  h.add('Papers/My paper 2024.pdf');assert.equal(h.plugin.targetKey(note('g.md','Papers/My paper 2024.pdf')),null);assert.equal(h.plugin.targetKey(note('h.md','Papers/No such file.pdf')),null);
 }finally{h.dispose();}
});
test('the sidebar comes forward with an opened source unless the reader turned that off; a link to one annotation still shows it; annotation notes are marked for styling',async()=>{
 const h=host();try{
  let shown=0;h.plugin.openSidebar=async()=>{shown++;};
  assert.equal(h.plugin.display.sidebarOnOpen,true);await h.plugin.sidebarForOpened();assert.equal(shown,1);
  await h.plugin.setDisplay({sidebarOnOpen:false});await h.plugin.sidebarForOpened();assert.equal(shown,1);await h.plugin.sidebarForOpened(true);assert.equal(shown,2);
  // The choice is kept with the other display settings.
  assert.equal(h.plugin.display.sidebarOnOpen,false);
  // A pane showing a note with a target carries the class; one without does not; it goes when the property goes.
  const doc=h.dom.window.document,pane=file=>{const view=Object.create(MarkdownView.prototype);view.file=file;view.containerEl=doc.createElement('div');return {view};};
  const annotated=h.add('Notes/Paper.md','',{'annotation-target':'paper.pdf'}),plain=h.add('Notes/Plain.md','',{}),a=pane(annotated),b=pane(plain),other={view:{containerEl:doc.createElement('div')}};
  h.app.workspace.iterateAllLeaves=fn=>{for(const leaf of [a,b,other])fn(leaf);};
  h.plugin.markAnnotationNotes();assert.ok(a.view.containerEl.classList.contains('annotator-note'));assert.equal(b.view.containerEl.classList.contains('annotator-note'),false);assert.equal(other.view.containerEl.className,'');
  h.metadata.set(annotated.path,{frontmatter:{}});h.plugin.markAnnotationNotes();assert.equal(a.view.containerEl.classList.contains('annotator-note'),false);
 }finally{h.dispose();}
});
test('a new annotation note starts as the reader set it: another heading, or a template note; a template that is missing or already holds annotations is not used, and says so',async()=>{
 const h=host();try{await h.plugin.onload();const made=[];h.app.vault.create=async(path,text)=>{made.push([path,text]);return h.add(path,text,{'annotation-target':path.replace(/\.annotations\.md$/,'')});};h.app.vault.cachedRead=async file=>h.contents.get(file.path);
  h.add('a.pdf');h.add('b.pdf');h.add('c.pdf');h.add('d.pdf');
  // As it always was.
  await h.plugin.ensureNote('a.pdf');assert.deepEqual(made.at(-1),['a.pdf.annotations.md','---\nannotation-target: "a.pdf"\n---\n\n# Annotations\n']);
  // Another heading.
  await h.plugin.setDisplay({noteHeading:'## Highlights'});await h.plugin.ensureNote('b.pdf');assert.equal(made.at(-1)[1],'---\nannotation-target: "b.pdf"\n---\n\n## Highlights\n');
  // A template note, named as a path or a link.
  h.add('Templates/Annotation note.md','---\nstatus: unread\n---\n# {{title}}\n\n## Highlights\n');h.app.metadataCache.getFirstLinkpathDest=path=>h.files.get(path)||h.files.get(path+'.md')||null;
  await h.plugin.setDisplay({noteTemplate:'[[Templates/Annotation note]]'});await h.plugin.ensureNote('c.pdf');assert.equal(made.at(-1)[1],'---\nannotation-target: "c.pdf"\nstatus: unread\n---\n\n# c\n\n## Highlights\n');
  // A template that is not there: the heading is used and the reader is told; nothing is left half-made.
  await h.plugin.setDisplay({noteTemplate:'Templates/Gone.md'});await h.plugin.ensureNote('d.pdf');assert.equal(made.at(-1)[1],'---\nannotation-target: "d.pdf"\n---\n\n## Highlights\n');assert.equal(made.length,4);
 }finally{h.dispose();}
});
test('links to passages of a PDF in other notes are taken in as highlights, once, and the notes are left alone',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  const pdf=h.add('Papers/Paper.pdf'),settle=async()=>{for(let turn=0;turn<40;turn++)await new Promise(resolve=>setTimeout(resolve,0));};
  // One page, in runs as the PDF library gives them: an empty run at a line's end, and a ligature the page shows as one letter.
  const read=['Trace-based ','Just-in-Time','',' is efficient'],shown=['Trace-based ','Just-in-Time','',' is efﬁcient'];
  const page={getTextContent:async options=>({items:(options?.disableNormalization?shown:read).map(str=>({str}))})};
  const leaf=new WorkspaceLeaf();leaf.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(leaf.contentEl);leaf.app=h.app;leaf.view=new FileView(leaf);leaf.view.file=pdf;leaf.view.getViewType=()=>'pdf';leaf.view.getState=()=>({file:pdf.path,page:1});
  leaf.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['selectionfixture'],numPages:1,getPage:async()=>page}}}}};
  h.app.workspace.getLeavesOfType=type=>type==='pdf'?[leaf]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};
  h.app.vault.process=async(file,change)=>{const next=change(h.contents.get(file.path));h.contents.set(file.path,next);return next;};h.app.vault.create=async(path,text)=>h.add(path,text,{'annotation-target':'Papers/Paper.pdf'});
  h.app.metadataCache.getFirstLinkpathDest=path=>path==='Paper.pdf'||path==='Papers/Paper.pdf'?pdf:h.files.get(path)||null;
  // Two notes link to passages; one link is to the page only, one to another file, one to a page the PDF has not.
  const first='Reading notes.md',second='Folder/Other.md';
  h.add(first,'kept as written',{});h.metadata.set(first,{frontmatter:{},links:[{link:'Paper.pdf#page=1&selection=0,0,1,4&color=blue'},{link:'Paper.pdf#page=1'},{link:'Elsewhere.pdf#page=1&selection=0,0,0,3'}],embeds:[{link:'Papers/Paper.pdf#page=1&selection=3,4,3,12'}]});
  h.add(second,'also kept',{});h.metadata.set(second,{frontmatter:{},links:[{link:'Paper.pdf#page=1&selection=0,0,1,4'},{link:'Paper.pdf#page=7&selection=0,0,0,3'},{link:'Paper.pdf#page=1&selection=3,0,9,2'}]});
  await h.plugin.onload();h.plugin.bindSources();await settle();const binding=h.plugin.bindings.get(leaf.view);await binding.host.loading;await settle();
  const before=Notice.messages.length;await h.plugin.importSelectionLinks('Papers/Paper.pdf');await settle();
  const rows=h.plugin.notes.get('Papers/Paper.pdf').records,quote=row=>row.target[0].selector.find(each=>each.type==='TextQuoteSelector').exact;
  // The two passages, each once: the one two notes link to names both, and the ligature is the reader's two letters.
  assert.deepEqual(rows.map(quote).sort(),['Trace-based Just','efficient']);
  const both=rows.find(row=>quote(row)==='Trace-based Just'),lig=rows.find(row=>quote(row)==='efficient');
  assert.equal(both.text,'Linked from [[Reading notes]], [[Folder/Other]].');assert.equal(lig.text,'Linked from [[Reading notes]].');
  assert.equal(both.nativePdf.from,'selection:1:0,0,1,4');assert.equal(lig.nativePdf.from,'selection:1:3,4,3,12');
  assert.match(String(Notice.messages.slice(before).at(-1)),/2 linked passages taken in as highlights\. 2 could not be placed\./);
  // The first link's colour is its highlight's ink; the notes that hold the links are untouched.
  const note=h.plugin.notes.get('Papers/Paper.pdf').note,stored=h.contents.get(note.path);assert.match(stored,/"exact":"Trace-based Just"/);assert.equal(h.contents.get(first),'kept as written');assert.equal(h.contents.get(second),'also kept');
  // Again: nothing new, and it says so.
  const again=Notice.messages.length;await h.plugin.importSelectionLinks('Papers/Paper.pdf');await settle();assert.equal(h.plugin.notes.get('Papers/Paper.pdf').records.length,2);assert.equal(h.contents.get(note.path),stored);
  assert.match(String(Notice.messages.slice(again).at(-1)),/could be placed|already/);
  // A PDF no note links to says so and makes no note.
  h.metadata.set(first,{frontmatter:{}});h.metadata.set(second,{frontmatter:{}});const quiet=Notice.messages.length;await h.plugin.importSelectionLinks('Papers/Paper.pdf');assert.match(String(Notice.messages.slice(quiet).at(-1)),/No note links to a passage of this PDF/);
 }finally{h.dispose();}
});
test('links to rectangles of a PDF\'s pages are taken in as areas, once, with the notes that link to them',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  const pdf=h.add('Papers/Paper.pdf'),settle=async()=>{for(let turn=0;turn<40;turn++)await new Promise(resolve=>setTimeout(resolve,0));};
  // A page as pdf.js gives it at scale 1: US Letter, its units up from the bottom left, the shown page down from the top left.
  const page={rotate:0,getTextContent:async()=>({items:[{str:'A figure'}]}),getViewport:()=>({width:612,height:792,convertToViewportRectangle:([x1,y1,x2,y2])=>[x1,792-y1,x2,792-y2]})};
  const leaf=new WorkspaceLeaf();leaf.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(leaf.contentEl);leaf.app=h.app;leaf.view=new FileView(leaf);leaf.view.file=pdf;leaf.view.getViewType=()=>'pdf';leaf.view.getState=()=>({file:pdf.path,page:1});
  leaf.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['rectfixture'],numPages:1,getPage:async()=>page}}}}};
  h.app.workspace.getLeavesOfType=type=>type==='pdf'?[leaf]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};
  h.app.vault.process=async(file,change)=>{const next=change(h.contents.get(file.path));h.contents.set(file.path,next);return next;};h.app.vault.create=async(path,text)=>h.add(path,text,{'annotation-target':'Papers/Paper.pdf'});
  h.app.metadataCache.getFirstLinkpathDest=path=>path==='Paper.pdf'||path==='Papers/Paper.pdf'?pdf:h.files.get(path)||null;
  // Two notes link to one rectangle (corners written either way round), one to a rectangle off the page, one to a page the PDF has not; and one to a passage.
  h.add('Figures.md','kept',{});h.metadata.set('Figures.md',{frontmatter:{},embeds:[{link:'Paper.pdf#page=1&rect=61.2,396,306,712.8&color=blue'}],links:[{link:'Paper.pdf#page=1&rect=2000,2000,2100,2100'},{link:'Paper.pdf#page=4&rect=1,2,300,400'}]});
  h.add('More.md','also kept',{});h.metadata.set('More.md',{frontmatter:{},links:[{link:'Paper.pdf#page=1&rect=306,712.8,61.2,396'},{link:'Paper.pdf#page=1&selection=0,0,0,8'}]});
  await h.plugin.onload();h.plugin.bindSources();await settle();const binding=h.plugin.bindings.get(leaf.view);await binding.host.loading;await settle();
  const before=Notice.messages.length;await h.plugin.importSelectionLinks('Papers/Paper.pdf');await settle();
  const rows=h.plugin.notes.get('Papers/Paper.pdf').records,area=rows.find(row=>row.nativePdf?.from?.startsWith('rect:')),passage=rows.find(row=>row.nativePdf?.from?.startsWith('selection:'));
  assert.equal(rows.length,2);assert.ok(passage);
  // The area is where the rectangle is, as a fraction of the page from its top left: x 10%, y 10%, 40% wide, 40% tall.
  assert.equal(area.target[0].selector[0].value,'page=1&xywh=percent:10,10,40,40');assert.equal(area.color,'blue');assert.equal(area.nativePdf.page,1);
  assert.equal(area.text,'Linked from [[Figures]], [[More]].','no picture can be drawn here, so the note is the links alone');
  assert.match(String(Notice.messages.slice(before).at(-1)),/^1 linked passage and 1 linked region taken in as highlights and areas\. 2 could not be placed\.$/);
  assert.equal(h.contents.get('Figures.md'),'kept');assert.equal(h.contents.get('More.md'),'also kept');
  // Again: nothing new.
  const stored=h.contents.get(h.plugin.notes.get('Papers/Paper.pdf').note.path),again=Notice.messages.length;await h.plugin.importSelectionLinks('Papers/Paper.pdf');await settle();
  assert.equal(h.contents.get(h.plugin.notes.get('Papers/Paper.pdf').note.path),stored);assert.match(String(Notice.messages.slice(again).at(-1)),/already|could be placed/);
 }finally{h.dispose();}
});
test('a source tied to a note that is gone finds the note that names it, or is simply unannotated',async()=>{
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};let saves=0;const persist=h.plugin.persist.bind(h.plugin);h.plugin.persist=async()=>{saves++;return persist();};
  h.add('Paper.pdf');h.add('Lone.pdf');h.add('Twice.pdf');const real=h.add('Real notes.md','',{'annotation-target':'Paper.pdf'});h.add('One.md','',{'annotation-target':'Twice.pdf'});h.add('Two.md','',{'annotation-target':'Twice.pdf'});
  await h.plugin.onload();
  // Ties to notes that no longer exist, as a deletion or a rename outside the app leaves them.
  h.plugin.associations['Paper.pdf']='Gone.md';h.plugin.associations['Lone.pdf']='Also gone.md';h.plugin.associations['Twice.pdf']='Gone too.md';
  await h.plugin.loadNote('Paper.pdf');assert.equal(h.plugin.notes.get('Paper.pdf').note,real);assert.equal(h.plugin.notes.get('Paper.pdf').error,undefined);assert.notEqual(h.plugin.associations['Paper.pdf'],'Gone.md');
  await h.plugin.loadNote('Lone.pdf');assert.equal(h.plugin.notes.get('Lone.pdf').note,null);assert.equal(h.plugin.notes.get('Lone.pdf').error,undefined);assert.equal(h.plugin.associations['Lone.pdf'],undefined);
  // Two notes name the source and the tie cannot say which: that is said, as before.
  await h.plugin.loadNote('Twice.pdf');assert.match(h.plugin.notes.get('Twice.pdf').error,/Multiple annotation notes target this source/);
  assert.ok(saves>=3,'the dropped ties are saved');
  // While the vault is still being read, a missing note may only be not there yet: the tie is kept and the wait is said.
  h.plugin.layoutReady=false;h.plugin.associations['Lone.pdf']='Not yet.md';await h.plugin.loadNote('Lone.pdf');assert.match(h.plugin.notes.get('Lone.pdf').error,/Associated annotation note is missing/);assert.equal(h.plugin.associations['Lone.pdf'],'Not yet.md');
 }finally{h.dispose();}
});
test('a file Obsidian opened from outside the vault is shown without annotations, and nothing is written beside it',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  const created=[];
  // As Obsidian 1.14.4 and later hand them over: a path that is a file address, and a way to ask for the real path.
  const outside=new TFile('file:/Users/someone/Downloads/Paper.pdf');outside.getRealPath=()=>'/Users/someone/Downloads/Paper.pdf';
  const inside=h.add('Papers/Inside.pdf');
  const leaves=[],leaf=file=>{const item=new WorkspaceLeaf();item.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(item.contentEl);item.app=h.app;item.view=new FileView(item);item.view.file=file;item.view.getViewType=()=>'pdf';item.view.viewer={child:{pdfViewer:{pdfViewer:null}}};leaves.push(item);return item;};
  const there=leaf(outside),here=leaf(inside);
  h.app.workspace.getLeavesOfType=type=>type==='pdf'?leaves:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>there;
  const before=Notice.messages.length;await h.plugin.onload();
  // Every way the plugin writes a file is watched from here on.
  const write=h.app.vault.adapter.write,binary=h.app.vault.createBinary;h.app.vault.create=async(path,text)=>{created.push(path);return h.add(path,text);};h.app.vault.createBinary=async(path,bytes)=>{created.push(path);return binary(path,bytes);};h.app.vault.adapter.write=async(path,raw)=>{created.push(path);return write(path,raw);};
  // While Obsidian is still reading the notes' properties (a restored tab), nothing is said: no note may be known yet.
  h.plugin.bindSources();assert.equal(Notice.messages.slice(before).filter(message=>/outside your vault/.test(message.textContent??String(message))).length,0);
  h.events.get('metadata:resolved')();
  h.plugin.bindSources();h.plugin.bindSources();for(let turn=0;turn<20;turn++)await new Promise(resolve=>setTimeout(resolve,0));
  // The file in the vault is annotated as ever; the one outside gets no painter and no note is looked for.
  assert.ok(h.plugin.bindings.has(here.view));assert.ok(!h.plugin.bindings.has(there.view));assert.equal(h.plugin.sourceKey(there.view),null);assert.equal(h.plugin.sourceKey(here.view),'Papers/Inside.pdf');
  // Said once, however often the tabs are looked over.
  const said=Notice.messages.slice(before).filter(message=>/outside your vault/.test(message.textContent??String(message)));assert.equal(said.length,1);assert.match(said[0].textContent,/shown without annotations/);
  // With it, the way to have them: one press copies the file in (what the press does is tested with the address).
  assert.equal(said[0].querySelector('button').textContent,'Annotate a copy in the vault');
  // Whatever asks for its note is refused, in every form such a path takes, and nothing was written anywhere.
  for(const key of ['file:/Users/someone/Downloads/Paper.pdf','file:///C:/Users/someone/Paper.pdf','/Users/someone/Downloads/Paper.pdf','C:\\Users\\someone\\Paper.pdf'])await assert.rejects(h.plugin.ensureNote(key),/outside your vault/,key);
  assert.deepEqual(created.filter(path=>/Downloads|someone|^file:|^\//.test(path)),[]);
  // An embed of such a file is left as Obsidian made it.
  const embed={containerEl:h.dom.window.document.createElement('div'),register(){}};h.plugin.bindEmbeddedPdf(embed,outside);assert.equal(h.plugin.embedded.size,0);
  // Paths of the vault are never taken for outside ones.
  for(const path of ['Papers/Inside.pdf','a.pdf','file notes/a.pdf','C/a.pdf','Annotator sources/abc.pdf'])assert.equal(h.plugin.outsideVault({path}),false,path);
 }finally{h.dispose();}
});
test('a default folder written from the vault\'s own folder ("../papers/") names the same place beside the vault on every computer',async()=>{
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};await h.plugin.onload();
  const named=h.add('Named.md','',{'annotation-target':'a.pdf'}),direct=h.add('Direct.md','',{'annotation-target':'../papers/b.pdf'}),inner=h.add('Notes/Inner.md','',{'annotation-target':'../Kept.pdf'});h.add('Kept.pdf');
  h.app.metadataCache.getFirstLinkpathDest=(path,from)=>path==='../Kept.pdf'&&from==='Notes/Inner.md'?h.files.get('Kept.pdf'):h.files.get(path)||null;
  // Without a folder on this computer to start from (a phone), such a path names nothing.
  h.plugin.customDefaultPath='../papers/';assert.equal(h.plugin.targetKey(named),null);assert.equal(h.plugin.targetKey(direct),null);
  for(const [base,address] of [['/home/user/Dropbox/Vault','file:///home/user/Dropbox/papers/'],['/home/user/Dropbox/Vault/','file:///home/user/Dropbox/papers/'],['C:\\Users\\user\\Dropbox\\Vault','file:///C:/Users/user/Dropbox/papers/']]){
   h.app.vault.adapter.getBasePath=()=>base;Platform.isWin=base.startsWith('C:');
   try{
    assert.equal(h.plugin.targetKey(named),`remote:${address}a.pdf`,base);
    // The same as the target itself.
    assert.equal(h.plugin.targetKey(direct),`remote:${address}b.pdf`,base);
    // Several folders, tried in order; one written for the other kind of computer is passed over.
    h.plugin.customDefaultPath='Papers/\n../papers/';assert.equal(h.plugin.targetKey(named),`remote:${address}a.pdf`);h.plugin.customDefaultPath='../papers/';
    // A relative target that is a file of the vault is that file, as before.
    assert.equal(h.plugin.targetKey(inner),'Kept.pdf');
   }finally{Platform.isWin=false;}
  }
  // "./" stays inside the vault's folder, and is then simply a file of the vault when it is there.
  h.app.vault.adapter.getBasePath=()=>'/home/user/Dropbox/Vault';h.plugin.customDefaultPath='./';assert.equal(h.plugin.targetKey(h.add('Root.md','',{'annotation-target':'Kept.pdf'})),'Kept.pdf');
 }finally{h.dispose();}
});
test('a PDF embedded in a note or on a Canvas gets its highlights when it has an annotation note, and is let go with its embed',async()=>{
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};const doc=h.dom.window.document,settle=async()=>{for(let turn=0;turn<30;turn++)await new Promise(resolve=>setTimeout(resolve,0));};
  h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  const made=[],original=function(info,file,subpath){const containerEl=doc.createElement('div');doc.body.append(containerEl);const embed={containerEl,file,subpath,info,_loaded:true,unloads:[],register(done){this.unloads.push(done);},unload(){this._loaded=false;for(const done of this.unloads.splice(0))done();},self:this};made.push(embed);return embed;};
  const registry={embedByExtension:{pdf:original,md:()=>null}};h.app.embedRegistry=registry;
  const paper=h.add('Paper.pdf'),bare=h.add('Bare.pdf');h.add('Paper notes.md','',{'annotation-target':'Paper.pdf'});
  await h.plugin.onload();
  // Obsidian's maker is wrapped: it is still called with what it was given, and its embed is handed back as it made it.
  assert.notEqual(registry.embedByExtension.pdf,original);
  const info={containerEl:doc.createElement('div')},first=registry.embedByExtension.pdf.call(registry.embedByExtension,info,paper,'#page=2');
  assert.equal(first,made[0]);assert.equal(first.info,info);assert.equal(first.subpath,'#page=2');assert.equal(first.self,registry.embedByExtension);
  await settle();
  assert.equal(h.plugin.embedded.size,1);const [stand]=h.plugin.embedded.keys(),binding=h.plugin.bindings.get(stand);
  assert.equal(binding.file,'Paper.pdf');assert.equal(stand.contentEl,first.containerEl);assert.equal(stand.file,paper);assert.ok(h.plugin.notes.has('Paper.pdf'),'its annotations are read');
  // A PDF with no annotation note, something that is not a file, and an embed with no element: made as Obsidian makes them, and nothing more.
  // (The one with no note only waits to be pressed on, to be annotated; what it waits with goes with it.)
  const untouched=registry.embedByExtension.pdf(info,bare,'');assert.equal(untouched,made[1]);registry.embedByExtension.pdf(info,null,'');registry.embedByExtension.pdf(info,{path:'Paper.pdf'},'');
  made.push=function(embed){delete embed.containerEl;return Array.prototype.push.call(this,embed);};registry.embedByExtension.pdf(info,paper,'');made.push=Array.prototype.push;
  await settle();assert.equal(h.plugin.embedded.size,1);assert.equal(first.unloads.length,1);assert.equal(untouched.unloads.length,1);assert.equal(h.plugin.waitingEmbeds.size,1);assert.ok(!h.plugin.bindings.has(untouched));
  untouched.unload();assert.equal(h.plugin.waitingEmbeds.size,0);
  // Looking over the open tabs leaves an embed alone, on the page or off it: a note out of sight is taken off the page and put back.
  first.containerEl.remove();h.plugin.bindSources();assert.equal(h.plugin.embedded.size,1);assert.ok(h.plugin.bindings.has(stand));doc.body.append(first.containerEl);
  // When Obsidian unloads the embed, its painter goes with it.
  let disposed=0;const dispose=binding.host.dispose.bind(binding.host);binding.host.dispose=()=>{disposed++;dispose();};
  first.unload();assert.equal(h.plugin.embedded.size,0);assert.ok(!h.plugin.bindings.has(stand));assert.equal(disposed,1);first.unload();assert.equal(disposed,1);
  // An embed Obsidian made and never loaded is never unloaded either: once it is neither loaded nor on the page it is let go.
  const idle=registry.embedByExtension.pdf(info,paper,'');await settle();assert.equal(h.plugin.embedded.size,1);idle._loaded=false;h.plugin.bindSources();assert.equal(h.plugin.embedded.size,1,'still on the page');idle.containerEl.remove();h.plugin.bindSources();assert.equal(h.plugin.embedded.size,0);assert.equal(h.plugin.bindings.size,0);
  // The setting: off, embeds are Obsidian's alone, and the ones showing are let go at once.
  registry.embedByExtension.pdf(info,paper,'');await settle();assert.equal(h.plugin.embedded.size,1);
  h.plugin.display={...h.plugin.display,embeddedHighlights:false};h.plugin.releaseEmbedded();assert.equal(h.plugin.embedded.size,0);assert.equal(h.plugin.bindings.size,0);
  registry.embedByExtension.pdf(info,paper,'');await settle();assert.equal(h.plugin.embedded.size,0);
  // Unloading the plugin gives Obsidian its own maker back.
  for(const fn of h.plugin.cleanups.splice(0).reverse())fn();assert.equal(registry.embedByExtension.pdf,original);
 }finally{h.dispose();}
});
// A PDF embedded by Obsidian's maker, on the same document as `matchPdf`'s tab: its own element and viewer, as Obsidian makes them.
function embedMaker(h,leaf){
 const doc=h.dom.window.document,documentOf=()=>leaf.view.viewer.child.pdfViewer.pdfViewer.pdfDocument;
 const make=function(_info,file){const containerEl=doc.createElement('div');containerEl.className='pdf-embed';doc.body.append(containerEl);return {containerEl,file,_loaded:true,unloads:[],viewer:{child:{pdfViewer:{pdfViewer:{currentPageNumber:1,get pdfDocument(){return documentOf();}}}}},register(done){this.unloads.push(done);},unload(){this._loaded=false;for(const done of this.unloads.splice(0))done();}};};
 h.app.embedRegistry={embedByExtension:{pdf:make}};
}
const pageOf=words=>`<div class="page" data-page-number="1"><div class="textLayer"><span>${words}</span></div></div>`;
// The passage "machine translation" selected in a page as `pageOf` makes it, and the pointer let go over it.
function selectIn(h,root){
 const w=h.dom.window,text=root.querySelector('.textLayer span').firstChild,range=w.document.createRange();range.setStart(text,7);range.setEnd(text,26);
 const selection=w.getSelection();selection.removeAllRanges();selection.addRange(range);
 text.parentElement.dispatchEvent(new w.MouseEvent('pointerup',{bubbles:true,cancelable:true,button:0}));
}
const pressOn=(h,target,type='pointerdown')=>target.dispatchEvent(new h.dom.window.MouseEvent(type,{bubbles:true,cancelable:true,button:0}));
test('an embedded PDF is annotated where it is: a selection gets the tab\'s bar, and what is made goes into the PDF\'s own note, never the note it is embedded in, and shows at once in the embed, the tab and the sidebar',async()=>{
 const {Menu}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{
  const words='Neural machine translation is studied here.',key='Papers/Paper.pdf';
  const {pdf,leaf}=matchPdf(h,[[words]]);const w=h.dom.window,doc=w.document;w.Range.prototype.getBoundingClientRect=()=>({left:10,top:200,bottom:210,right:40,width:30,height:10});w.Range.prototype.getClientRects=()=>[];
  // Y names the PDF; X only embeds it.
  const y=h.add('Notes/Paper notes.md','',{'annotation-target':key}),x=h.add('Notes/Reading list.md','![[Paper.pdf#page=1]]\n',{}),xBefore=h.contents.get(x.path);
  embedMaker(h,leaf);await h.plugin.onload();h.plugin.bindSources();
  const embed=h.app.embedRegistry.embedByExtension.pdf({},pdf,'#page=1');await settleMatches();
  const [stand]=h.plugin.embedded.keys(),inEmbed=h.plugin.bindings.get(stand).host,inTab=h.plugin.bindings.get(leaf.view).host;await inEmbed.loading;await inTab.loading;
  embed.containerEl.innerHTML=pageOf(words);leaf.contentEl.innerHTML=pageOf(words);await settleMatches();
  const bar=()=>doc.querySelector('.annotator-selection-actions'),page=()=>embed.containerEl.querySelector('.page');
  // A press in the embed makes it the PDF being worked in: the commands and the composer go to it, not to the tab.
  h.plugin.lastSource=leaf.view;pressOn(h,page());assert.equal(h.plugin.lastSource,stand);assert.equal(h.plugin.sourceKey(stand),key);
  // The selection gets the bar the tab has: the style, six inks and Note, and it says which PDF is in hand.
  selectIn(h,embed.containerEl);assert.ok(bar(),'the selection bar');assert.equal(bar().querySelectorAll('.annotator-ink-swatch').length,6);assert.ok(bar().querySelector('.annotator-selection-note'));assert.ok(bar().querySelector('.annotator-selection-style'));
  assert.equal(h.plugin.currentFile,key);
  // A colour marks it, through the tab's own path: into Y, which the tab and the embed both show at once.
  bar().querySelector('[data-annotator-ink="blue"]').click();await settleMatches();
  let rows=h.plugin.notes.get(key).records;assert.equal(rows.length,1);assert.equal(quoteOfRow(rows[0]),'machine translation');assert.equal(rows[0].color,'blue');
  assert.match(h.contents.get(y.path),/machine translation/);assert.equal(h.contents.get(x.path),xBefore,'nothing is written into the note the PDF is embedded in');
  assert.ok(Array.isArray(inEmbed.matches.get(rows[0].id)),'placed in the embed');assert.ok(Array.isArray(inTab.matches.get(rows[0].id)),'placed in the tab');
  assert.equal(h.plugin.currentFile,key);assert.equal(h.plugin.editing?.annotation.id,rows[0].id,'and in the sidebar, selected');
  // An existing highlight in the embed has the tab's menu (right-click, or the menu key): its colours, its note, Delete.
  const mark=doc.createElement('button');mark.className='annotator-native-mark';mark.dataset.annotationId=rows[0].id;page().append(mark);
  let shown=null;const atMouse=Menu.prototype.showAtMouseEvent;Menu.prototype.showAtMouseEvent=function(){shown=this;return this;};
  const menuOn=target=>{shown=null;const event=new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true});target.dispatchEvent(event);return event.defaultPrevented;};
  try{
   h.plugin.lastSource=leaf.view;assert.equal(menuOn(mark),true);assert.equal(h.plugin.lastSource,stand);
   const titles=shown.items.map(item=>item.title);for(const title of ['Add note','Green','Delete'])assert.ok(titles.includes(title),title);
   shown.items.find(item=>item.title==='Green').run();await settleMatches();
   rows=h.plugin.notes.get(key).records;assert.equal(rows[0].color,"green");assert.equal(h.contents.get(x.path),xBefore);
   // Its note is written beside it, in the embed.
   menuOn(mark);shown.items.find(item=>item.title==='Add note').run();assert.equal(h.plugin.editMode,true);assert.equal(h.plugin.editing.annotation.id,rows[0].id);assert.equal(h.plugin.bindingFor(key).host,inEmbed,"the composer goes beside it, in the embed");
   h.plugin.updateComment('Seen in the reading list.');await h.plugin.save();await settleMatches();
   rows=h.plugin.notes.get(key).records;assert.equal(rows[0].text,'Seen in the reading list.');assert.match(h.contents.get(y.path),/Seen in the reading list\./);assert.equal(h.contents.get(x.path),xBefore);
   // A press back in the tab gives it back the commands.
   pressOn(h,leaf.contentEl.querySelector('.page'));assert.equal(h.plugin.lastSource,leaf.view);
   // On a Canvas, a card not yet selected is Canvas's: a press selects it, the menu is Obsidian's, a selection gets no bar.
   const card=doc.createElement('div');card.className='canvas-node';doc.body.append(card);card.append(embed.containerEl);
   pressOn(h,page());assert.equal(h.plugin.lastSource,leaf.view);assert.equal(menuOn(mark),false);assert.equal(shown,null);
   selectIn(h,embed.containerEl);await settleMatches();assert.equal(bar(),null);
   // Selected (Obsidian marks it is-focused), it is annotated as in a note.
   card.classList.add('is-focused');pressOn(h,page());assert.equal(h.plugin.lastSource,stand);selectIn(h,embed.containerEl);assert.ok(bar());pressOn(h,doc.body);assert.equal(bar(),null);
   assert.equal(menuOn(mark),true);
   // Delete, from the embed's menu: gone from the note, and the deletion can be undone as in the tab.
   shown.items.find(item=>item.title==='Delete').run();await settleMatches();assert.equal(h.plugin.notes.get(key).records.length,0);assert.equal(h.contents.get(x.path),xBefore);
   // Turned off, an embed only shows: no bar, and its menu is Obsidian's.
   // Areas, drawings and text boxes are made and moved there as in the tab, through the tab's own handlers.
   assert.equal(typeof inEmbed.onArea,'function');assert.equal(typeof inEmbed.onAreaChange,'function');assert.equal(typeof inEmbed.onTextBox,'function');assert.equal(inEmbed.onPage,null,'an embed scrolled is not the reading position');
   h.plugin.lastSource=stand;h.plugin.display={...h.plugin.display,embeddedAnnotate:false};h.plugin.annotateEmbedded(false);
   assert.equal(inEmbed.onArea,null);assert.equal(inEmbed.onAreaChange,null);assert.equal(h.plugin.lastSource,null,'the commands no longer go to it');assert.equal(typeof inTab.onArea,'function','the tab is as it was');
   h.plugin.lastSource=leaf.view;pressOn(h,page());assert.equal(h.plugin.lastSource,leaf.view);
   selectIn(h,embed.containerEl);await settleMatches();assert.equal(bar(),null);assert.equal(menuOn(mark),false);
   h.plugin.display={...h.plugin.display,embeddedAnnotate:true};h.plugin.annotateEmbedded(true);assert.equal(typeof inEmbed.onArea,'function');
  }finally{Menu.prototype.showAtMouseEvent=atMouse;}
  // A Canvas card not yet selected lets every press on its marks through to Canvas.
  const css=nodeRequire('fs').readFileSync(new URL('../styles.css',import.meta.url),'utf8');
  assert.match(css,/\.canvas-node:not\(\.is-focused\) \.annotator-native-marks \*:not\(#annotator\)::before[^{]*\{ pointer-events: none; \}/);
 }finally{h.dispose();}
});
test('an embed of a PDF with no annotation note reads nothing until the pointer comes over it; a passage selected while its text is still being read gets the bar once it is read, and its first highlight makes the note a tab would; other embeds of it then show it',async()=>{
 const h=host();try{
  const words='Neural machine translation is studied here.',key='Papers/Paper.pdf';
  const {pdf,leaf}=matchPdf(h,[[words]]);const w=h.dom.window,doc=w.document;w.Range.prototype.getBoundingClientRect=()=>({left:10,top:200,bottom:210,right:40,width:30,height:10});w.Range.prototype.getClientRects=()=>[];
  // No tab: only the embeds. Reading the PDF is counted.
  h.app.workspace.getLeavesOfType=type=>type==='annotator-sidebar'?[{}]:[];h.app.workspace.iterateAllLeaves=()=>{};
  const pdfDocument=leaf.view.viewer.child.pdfViewer.pdfViewer.pdfDocument,getPage=pdfDocument.getPage;let reads=0;pdfDocument.getPage=async n=>{reads++;return getPage(n);};
  embedMaker(h,leaf);await h.plugin.onload();h.plugin.bindSources();
  const one=h.app.embedRegistry.embedByExtension.pdf({},pdf,''),two=h.app.embedRegistry.embedByExtension.pdf({},pdf,'#page=1');
  one.containerEl.innerHTML=pageOf(words);two.containerEl.innerHTML=pageOf(words);await settleMatches();
  assert.equal(h.plugin.embedded.size,0);assert.equal(h.plugin.waitingEmbeds.size,2);assert.equal(reads,0,'nothing read');h.plugin.bindSources();assert.equal(h.plugin.embedded.size,0);
  // The pointer over its toolbar is not a start; over a page it is, before any press (binding redraws the pages, which would lose a selection being dragged).
  pressOn(h,one.containerEl,'pointerover');assert.equal(h.plugin.embedded.size,0);
  pressOn(h,one.containerEl.querySelector('.page'),'pointerover');assert.equal(h.plugin.embedded.size,1);assert.equal(h.plugin.waitingEmbeds.size,1);const [stand]=h.plugin.embedded.keys();assert.equal(reads,0,'read from the next turn on, not in the hover');
  pressOn(h,one.containerEl.querySelector('.page'));assert.equal(h.plugin.lastSource,stand,'the press makes it the PDF in hand');
  // Selected at once, before the text is read: the bar comes when it is.
  const bar=()=>doc.querySelector('.annotator-selection-actions');selectIn(h,one.containerEl);assert.equal(bar(),null);await settleMatches();assert.ok(bar(),'offered once the text is read');
  assert.equal([...h.files.keys()].some(path=>path.endsWith('.md')),false,'no note yet');
  bar().querySelector('[data-annotator-ink="yellow"]').click();await settleMatches();
  // The note a tab's first highlight makes: beside the PDF, named after it.
  const note=h.files.get('Papers/Paper.pdf.annotations.md');assert.ok(note);assert.match(h.contents.get(note.path),/machine translation/);assert.equal(h.plugin.notes.get(key).records.length,1);
  // The other embed shows it from the next look over the sources, without being pressed on.
  h.plugin.bindSources();assert.equal(h.plugin.waitingEmbeds.size,0);assert.equal(h.plugin.embedded.size,2);
  // Let go with their embeds.
  one.unload();two.unload();assert.equal(h.plugin.embedded.size,0);assert.equal(h.plugin.bindings.size,0);assert.equal(h.plugin.lastSource,null);
  // Turned off, an embed of a PDF with no note is pressed on in vain.
  const three=h.app.embedRegistry.embedByExtension.pdf({},h.add('Papers/Other.pdf'),'');three.containerEl.innerHTML=pageOf(words);h.plugin.display={...h.plugin.display,embeddedAnnotate:false};
  pressOn(h,three.containerEl.querySelector('.page'),'pointerover');three.containerEl.querySelector('.page').dispatchEvent(new w.FocusEvent('focusin',{bubbles:true}));assert.equal(h.plugin.embedded.size,0);assert.equal(h.plugin.waitingEmbeds.size,1);
  // On again, the focus going into it is a start too (a keyboard has no pointer).
  h.plugin.display={...h.plugin.display,embeddedAnnotate:true};three.containerEl.querySelector('.page').dispatchEvent(new w.FocusEvent('focusin',{bubbles:true}));assert.equal(h.plugin.embedded.size,1);assert.equal(h.plugin.waitingEmbeds.size,0);
 }finally{h.dispose();}
});
test('the note key opens the note with the bar gone, as the Note button does: the key let go over the page does not put the bar back over the note, in a tab or an embed',async()=>{
 const h=host();try{
  const words='Neural machine translation is studied here.',key='Papers/Paper.pdf';
  const {pdf,leaf}=matchPdf(h,[[words]]);const w=h.dom.window,doc=w.document;w.Range.prototype.getBoundingClientRect=()=>({left:10,top:200,bottom:210,right:40,width:30,height:10});w.Range.prototype.getClientRects=()=>[];
  h.add('Notes/Paper notes.md','',{'annotation-target':key});embedMaker(h,leaf);await h.plugin.onload();h.plugin.bindSources();
  const embed=h.app.embedRegistry.embedByExtension.pdf({},pdf,'');await settleMatches();const [stand]=h.plugin.embedded.keys();
  await h.plugin.bindings.get(stand).host.loading;await h.plugin.bindings.get(leaf.view).host.loading;
  embed.containerEl.innerHTML=pageOf(words);leaf.contentEl.innerHTML=pageOf(words);await settleMatches();
  const bar=()=>doc.querySelector('.annotator-selection-actions'),keyOn=(type,target,k='a')=>target.dispatchEvent(new w.KeyboardEvent(type,{key:k,bubbles:true,cancelable:true}));
  for(const root of [leaf.contentEl,embed.containerEl]){
   pressOn(h,root.querySelector('.page'));selectIn(h,root);assert.ok(bar(),'the bar is offered');const span=root.querySelector('.textLayer span');
   // A: the note opens, the bar goes; the key let go over the page (the note not yet focused) leaves it gone.
   keyOn('keydown',span);assert.equal(bar(),null);assert.equal(h.plugin.editMode,true);assert.equal(h.plugin.selection.exact,'machine translation');
   keyOn('keyup',span);await settleMatches();assert.equal(bar(),null,'not put back over the note');
   // Another passage selected while the note is open is offered the bar, as before.
   const text=span.firstChild,range=doc.createRange();range.setStart(text,0);range.setEnd(text,6);w.getSelection().removeAllRanges();w.getSelection().addRange(range);keyOn('keyup',span,'Shift');assert.ok(bar(),'a new passage gets its bar');
   pressOn(h,doc.body);h.plugin.cancelEdit();
  }
 }finally{h.dispose();}
});
test('where Obsidian has no embed maker to wrap, nothing is wrapped and nothing breaks',async()=>{
 for(const registry of [undefined,{},{embedByExtension:{}},{embedByExtension:{pdf:'not a function'}}]){const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};if(registry)h.app.embedRegistry=registry;await h.plugin.onload();assert.equal(h.plugin.embedded.size,0);if(registry?.embedByExtension)assert.equal(registry.embedByExtension.pdf,registry.embedByExtension.pdf);}finally{h.dispose();}}
});
test('a Zotero or Calibre link as a target is followed once to its file, remembered, and then an ordinary file outside the vault',async()=>{
 const fs=nodeRequire('fs'),os=nodeRequire('os'),path=nodeRequire('path'),root=fs.mkdtempSync(path.join(os.tmpdir(),'annotator-applink-'));
 const put=file=>{const full=path.join(root,file);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,'%PDF-1.7\n');return full;};
 const paper=put('Zotero/storage/IKUUN4F6/Paper.pdf'),book=put('Books/Jane Doe/A Book (7)/A Book - Jane Doe.epub');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};let saves=0;h.plugin.persist=async()=>{saves++;};
  const zotero=h.add('Z.md','',{'annotation-target':'zotero://open-pdf/library/items/IKUUN4F6?page=2'}),calibre=h.add('C.md','',{'annotation-target':'calibre://show-book/Books/7'}),item=h.add('I.md','',{'annotation-target':'zotero://select/library/items/Y2KGGJ99'});
  await h.plugin.onload();
  // Not followed yet: the note is an annotation note, and its key says a link is waiting.
  assert.equal(h.plugin.targetKey(zotero),'applink:zotero://open-pdf/library/items/IKUUN4F6?page=2');assert.equal(h.plugin.targetKey(calibre),'applink:calibre://show-book/Books/7');
  h.plugin.display={...h.plugin.display,zoteroFolder:path.join(root,'Zotero'),calibreLibraries:`${path.join(root,'Elsewhere')}\n${path.join(root,'Books')}`};
  await h.plugin.followAppLink('zotero://open-pdf/library/items/IKUUN4F6?page=2');await h.plugin.followAppLink('calibre://show-book/Books/7');
  assert.deepEqual(h.plugin.appLinkPaths,{'zotero://open-pdf/library/items/IKUUN4F6?page=2':paper,'calibre://show-book/Books/7':book});assert.equal(saves,2);
  // Followed: the key is the file's, as for any file outside the vault that has not been copied in yet.
  assert.equal(h.plugin.targetKey(zotero),`remote:file://${paper.split('/').map(encodeURIComponent).join('/')}`);
  assert.match(h.plugin.targetKey(calibre),/^remote:file:\/\/.*A%20Book%20-%20Jane%20Doe\.epub$/);
  // A link to the item and not to its PDF cannot be followed, and says what to do; nothing is remembered for it.
  await assert.rejects(h.plugin.followAppLink('zotero://select/library/items/Y2KGGJ99'),/copy the PDF's own link in Zotero/);assert.equal(h.plugin.targetKey(item),'applink:zotero://select/library/items/Y2KGGJ99');assert.equal(saves,2);
  await assert.rejects(h.plugin.followAppLink('https://example.org/a.pdf'),/not a Zotero, Calibre or DEVONthink link/);
  // On a phone there is no folder to look in: it says to open the note on a computer first.
  Platform.isMobile=true;try{await assert.rejects(h.plugin.followAppLink('calibre://show-book/Books/7'),/a phone or tablet cannot read it there\. On that computer, open the note and choose Annotate a copy in the vault/);}finally{Platform.isMobile=false;}
 }finally{h.dispose();fs.rmSync(root,{recursive:true,force:true});}
});
test('a DEVONthink link is followed on a Mac by asking DEVONthink, after one yes a session, and its file is then asked about and copied in',async()=>{
 const fs=nodeRequire('fs'),os=nodeRequire('os'),path=nodeRequire('path'),root=fs.mkdtempSync(path.join(os.tmpdir(),'annotator-devonthink-'));
 const put=(file,text)=>{const full=path.join(root,file);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,text);return full;};
 const A='22427A1B-F90C-482B-A7B1-6368992BCF35',B='FC97C304-899B-4635-82EB-849200C224FB',paper=put('Test.dtBase2/Files.noindex/pdf/8/Imported.pdf','%PDF-1.7 imported'),indexed=put('Papers/Indexed paper.pdf','%PDF-1.7 indexed');
 // The stand-in for osascript: DEVONthink's answers, as DEVONthink 4.4.2 gave them for a test database.
 let state='stopped',refuse=null;const files={[A]:paper,[B]:indexed},runs=[];
 const run=async args=>{runs.push(args.slice(4));if(refuse)return {status:1,stdout:'',stderr:refuse,timedOut:false};if(args[4]==='state')return {status:0,stdout:JSON.stringify({state}),stderr:'',timedOut:false};state='running';return {status:0,stdout:JSON.stringify(files[args[5]]?{state:'found',path:files[args[5]],pending:false}:{state:'missing'}),stderr:'',timedOut:false};};
 globalThis.__annotatorTestPdfJs=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:1,fingerprints:['x'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Passage'}]})})}),destroy:async()=>{}})});
 globalThis.__annotatorTestRequest=async()=>{throw new Error('Local files must not use HTTP');};
 const h=host();Platform.isDesktopApp=true;Platform.isMacOS=true;try{h.plugin.manifest={id:'obsidian-annotator'};h.app.vault.adapter.getBasePath=()=>'/unrelated/vault';
  const asked=[],copies=[];h.plugin.desktopScriptRunner=()=>run;h.plugin.devonthinkApproval=async(link,running)=>{asked.push({link,running});return answer;};h.plugin.sourceApproval=async url=>{copies.push(url);return 'yes';};let answer='no';
  const link=`x-devonthink-item://${A}?page=2`,note=h.add('D.md','Unchanged',{'annotation-target':link}),other=h.add('E.md','',{'annotation-target':`[Indexed](x-devonthink-item://${B.toLowerCase()})`}),gone=h.add('G.md','',{'annotation-target':'x-devonthink-item://00000000-0000-0000-0000-000000000000'});
  await h.plugin.onload();
  assert.equal(h.plugin.targetKey(note),`applink:${link}`);
  // Asked first, saying DEVONthink will be opened; "Not now" leaves DEVONthink unasked and nothing remembered, and is asked again next time.
  await assert.rejects(h.plugin.openNoteTarget(note),/DEVONthink was not asked/);assert.deepEqual(asked,[{link,running:false}]);assert.deepEqual(runs,[['state','']]);assert.deepEqual(h.plugin.appLinkPaths,{});
  answer='yes';await h.plugin.openNoteTarget(note);
  assert.deepEqual(asked,[{link,running:false},{link,running:false}]);assert.deepEqual(runs.slice(1),[['state',''],['path',A]]);
  // Followed, remembered, then an ordinary file outside the vault: asked about by its path, copied in, opened; the note is unchanged.
  assert.deepEqual(h.plugin.appLinkPaths,{[link]:paper});assert.equal(h.plugin.data.appLinkPaths[link],paper);
  assert.equal(copies.length,1);assert.ok(copies[0].startsWith('file://')&&copies[0].endsWith('/Imported.pdf'),copies[0]);
  const copy=h.opened[0].file;assert.ok(copy.path.startsWith('Annotator sources/'));assert.equal(new TextDecoder().decode(h.binaries.get(copy.path)),'%PDF-1.7 imported');assert.equal(h.plugin.targetKey(note),copy.path);assert.equal(h.contents.get(note.path),'Unchanged');
  // The yes holds for the session: the next link (in a Markdown link, its UUID in small letters) is followed without asking.
  await h.plugin.followAppLink(`x-devonthink-item://${B.toLowerCase()}`);assert.equal(asked.length,2);assert.equal(h.plugin.targetKey(other),`remote:file://${indexed.split('/').map(encodeURIComponent).join('/')}`);
  // An item no open database has: said, nothing remembered.
  await assert.rejects(h.plugin.followAppLink('x-devonthink-item://00000000-0000-0000-0000-000000000000'),/No database open in DEVONthink has the item/);assert.equal(h.plugin.targetKey(gone),'applink:x-devonthink-item://00000000-0000-0000-0000-000000000000');
  // A file that DEVONthink has moved since (to another database) and was never copied in: the link is followed again on opening.
  const moved=put('Other.dtBase2/Files.noindex/pdf/2/Indexed paper.pdf','%PDF-1.7 indexed');fs.rmSync(indexed);files[B]=moved;
  await h.plugin.openNoteTarget(other);assert.equal(h.plugin.appLinkPaths[`x-devonthink-item://${B.toLowerCase()}`],moved);assert.equal(copies.length,2);assert.ok(copies[1].endsWith('/Other.dtBase2/Files.noindex/pdf/2/Indexed%20paper.pdf'),copies[1]);
  // A path DEVONthink gives for a file that is not there (it renamed the file and lost track) is said, not remembered.
  files[A]=path.join(root,'Test.dtBase2/Files.noindex/pdf/8/Lost.pdf');await assert.rejects(h.plugin.followAppLink(`x-devonthink-item://${A}`),/but there is no file there\. Run Verify & Repair/);assert.equal(h.plugin.appLinkPaths[`x-devonthink-item://${A}`],undefined);
  // macOS's refusal reaches the reader with where to allow it.
  refuse='execution error: Error: Error: Not authorized to send Apple events to DEVONthink. (-1743)';await assert.rejects(h.plugin.followAppLink(`x-devonthink-item://${A}`),/Privacy & Security → Automation: under Obsidian, turn on DEVONthink/);refuse=null;
  // Not on a Mac, and not on a phone: said, with what to do instead, and nothing is run.
  const before=runs.length;Platform.isMacOS=false;await assert.rejects(h.plugin.followAppLink(`x-devonthink-item://${A}`),/on a Mac only\. On this computer, point annotation-target at the file's path/);
  Platform.isMobile=true;Platform.isMacOS=true;Platform.isDesktopApp=false;await assert.rejects(h.plugin.followAppLink(`x-devonthink-item://${A}`),/on a Mac only\. On the Mac that has the database, open this note and choose Annotate a copy in the vault/);assert.equal(runs.length,before);
 }finally{Platform.isMobile=false;Platform.isMacOS=false;Platform.isDesktopApp=false;h.dispose();fs.rmSync(root,{recursive:true,force:true});}
});
test('a note may name its source under a second property of the reader\'s choosing; annotation-target wins where both are there',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};h.add('Paper.pdf');h.add('Other.pdf');
  const byAlias=h.add('By alias.md','',{source:'Paper.pdf'}),both=h.add('Both.md','',{'annotation-target':'Other.pdf',source:'Paper.pdf'}),link=h.add('Link.md','',{source:'[[Paper.pdf]]'}),empty=h.add('Empty.md','',{'annotation-target':'',source:'Paper.pdf'}),none=h.add('None.md','',{title:'x'});
  await h.plugin.onload();
  // With no second property named, only annotation-target is read.
  for(const note of [byAlias,link,none])assert.equal(h.plugin.targetKey(note),null,note.path);assert.equal(h.plugin.targetKey(both),'Other.pdf');
  h.plugin.display={...h.plugin.display,targetAlias:'source'};
  assert.equal(h.plugin.targetKey(byAlias),'Paper.pdf');assert.equal(h.plugin.targetKey(link),'Paper.pdf');assert.equal(h.plugin.targetKey(empty),'Paper.pdf','an empty annotation-target does not hide the second property');
  assert.equal(h.plugin.targetKey(both),'Other.pdf','annotation-target wins');assert.equal(h.plugin.targetKey(none),null);
  // The kind of source is still its own property, read as before.
  const typed=h.add('Typed.md','',{source:'https://example.org/paper','annotation-target-type':'pdf'});assert.equal(h.plugin.targetType(typed),'pdf');
  // Such a note is an annotation note: nothing is said about a property that is nearly annotation-target.
  const nearly=h.add('Nearly.md','',{source:'Paper.pdf','annotator-target':'Other.pdf'}),before=Notice.messages.length;
  const leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async()=>{},setViewState:async()=>{}},view=new MarkdownView(leaf);view.file=nearly;leaf.view=view;h.app.workspace.getMostRecentLeaf=()=>leaf;h.plugin.autoOpen=false;h.events.get('file-open')(nearly);
  assert.equal(Notice.messages.length,before);
 }finally{h.dispose();}
});
test('new notes can be written with the second property instead of annotation-target, and everything that writes a target follows; annotation-target stays the default',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};await h.plugin.onload();const made=[];h.app.vault.create=async(path,text)=>{made.push([path,text]);return h.add(path,text);};h.app.vault.cachedRead=async file=>h.contents.get(file.path);
  for(const name of ['a.pdf','b.pdf','c.pdf','d.pdf'])h.add(name);
  // Off by default, and without a second property the choice says nothing: annotation-target, as always.
  assert.equal(h.plugin.display.writeTargetAlias,false);assert.equal(h.plugin.newNoteProperty(),'annotation-target');
  await h.plugin.setDisplay({writeTargetAlias:true});assert.equal(h.plugin.newNoteProperty(),'annotation-target');
  await h.plugin.ensureNote('a.pdf');assert.equal(made.at(-1)[1],'---\nannotation-target: "a.pdf"\n---\n\n# Annotations\n');
  // A second property named and chosen: new notes name their source in it, and are read by it.
  await h.plugin.setDisplay({targetAlias:'source'});assert.equal(h.plugin.newNoteProperty(),'source');
  const b=await h.plugin.ensureNote('b.pdf');assert.equal(made.at(-1)[1],'---\nsource: "b.pdf"\n---\n\n# Annotations\n');
  h.metadata.set(b.path,{frontmatter:{source:'b.pdf'}});assert.equal(h.plugin.targetKey(b),'b.pdf');
  // From a template that names its source under annotation-target: the note names it once, under the property chosen.
  h.add('Templates/Note.md','---\nannotation-target: "{{target}}"\nstatus: unread\n---\n# {{title}}\n');h.app.metadataCache.getFirstLinkpathDest=path=>h.files.get(path)||h.files.get(path+'.md')||null;
  await h.plugin.setDisplay({noteTemplate:'[[Templates/Note]]'});await h.plugin.ensureNote('c.pdf');assert.equal(made.at(-1)[1],'---\nsource: "c.pdf"\nstatus: unread\n---\n\n# c\n');
  // Turned off again: annotation-target.
  await h.plugin.setDisplay({writeTargetAlias:false,noteTemplate:''});await h.plugin.ensureNote('d.pdf');assert.equal(made.at(-1)[1],'---\nannotation-target: "d.pdf"\n---\n\n# Annotations\n');
  // The Base of everything annotated lists notes by either property.
  await h.plugin.setDisplay({writeTargetAlias:true});h.app.workspace.getLeaf=()=>({openFile:async()=>{}});const before=Notice.messages.length;await h.plugin.makeSourcesBase();
  assert.match(h.contents.get('Annotated sources.base'),/^filters:\n  and:\n    - or:\n        - '!note\["annotation-target"\]\.isEmpty\(\)'\n        - '!note\["source"\]\.isEmpty\(\)'\n/);
  assert.equal(String(Notice.messages[before]),'Annotated sources.base made. It lists every note that has an annotation-target or a “source” property.');
  // A note with no target says which properties were looked for.
  const none=h.add('None.md','',{title:'x'});assert.equal(h.plugin.unresolvedTarget(none),'This note has no annotation-target or “source” property, so there is no source to open.');
  // One that names it in the second property only is told about it by that name.
  assert.match(h.plugin.unresolvedTarget(h.add('Missing.md','',{source:'Missing.pdf'})),/^The source "Missing\.pdf" was not found in the vault/);
  assert.match(h.plugin.unresolvedTarget(h.add('Missing 2.md','',{'annotation-target':'Missing.pdf',source:'Other.pdf'})),/^The annotation-target "Missing\.pdf" was not found/);
 }finally{h.dispose();}
});
test('a note written for one annotation by the export names its source in "source" and is not read as a source\'s note by that property',async()=>{
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};h.add('Paper.pdf');await h.plugin.onload();h.plugin.display={...h.plugin.display,targetAlias:'source'};
  const exported=h.add('Paper annotations/One.md','',{'annotation-id':'abc',kind:'highlight',source:'[[Paper.pdf]]'}),reading=h.add('Reading.md','',{source:'[[Paper.pdf]]'});
  assert.equal(h.plugin.targetKey(exported),null);assert.equal(h.plugin.targetKey(reading),'Paper.pdf');
  // One that also names it in annotation-target is read by that, as before.
  assert.equal(h.plugin.targetKey(h.add('Both.md','',{'annotation-id':'x','annotation-target':'Paper.pdf'})),'Paper.pdf');
 }finally{h.dispose();}
});
test('"Annotate the copy from now on" changes the property the note names its source in',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{await h.plugin.onload();const w=h.dom.window;
  globalThis.createFragment=build=>{const fragment=w.document.createDocumentFragment();const proto=w.DocumentFragment.prototype;proto.createDiv??=function(o={}){const el=w.document.createElement('div');if(o.text)el.textContent=o.text;this.append(el);return el;};proto.createEl??=function(tag,o={}){const el=w.document.createElement(tag);if(o.text)el.textContent=o.text;for(const[k,v]of Object.entries(o.attr||{}))el.setAttribute(k,v);this.append(el);return el;};w.HTMLElement.prototype.createEl??=proto.createEl;build(fragment);return fragment;};
  h.app.fileManager={processFrontMatter:async(file,change)=>{const meta=h.metadata.get(file.path)||{frontmatter:{}};meta.frontmatter={...meta.frontmatter};change(meta.frontmatter);h.metadata.set(file.path,meta);}};
  const source=h.add('Scan.pdf'),copy=h.add('Scan (searchable).pdf'),button=(notice,label)=>[...notice.message.querySelectorAll('button')].find(el=>el.textContent===label);
  const offer=note=>{h.plugin.notes.set('Scan.pdf',{note,records:[]});h.plugin.offerSearchableCopy(source,copy,'Text recognised on 2 pages.');return Notice.shown.at(-1);};
  h.plugin.display={...h.plugin.display,targetAlias:'source',writeTargetAlias:true};
  // Named by the second property only: that property is changed, and no annotation-target is added.
  const byAlias=h.add('By alias.md','',{source:'Scan.pdf'});button(offer(byAlias),'Annotate the copy from now on').click();for(let i=0;i<5;i++)await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(h.metadata.get(byAlias.path).frontmatter,{source:'Scan (searchable).pdf'});
  // Named by annotation-target (which wins): that one, whatever new notes are written with.
  const both=h.add('Both.md','',{'annotation-target':'Scan.pdf',source:'Other.pdf'});button(offer(both),'Annotate the copy from now on').click();for(let i=0;i<5;i++)await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(h.metadata.get(both.path).frontmatter,{'annotation-target':'Scan (searchable).pdf',source:'Other.pdf'});
  // A note that names it in neither (a Dataview field) is offered no button.
  assert.equal(button(offer(h.add('Field.md','annotation-target:: [[Scan.pdf]]',{})),'Annotate the copy from now on'),undefined);
 }finally{delete globalThis.createFragment;h.dispose();}
});
test('the Base of everything annotated is made once, opened, and never written over',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};const made=[],opened=[];
  h.app.vault.create=async(path,text)=>{made.push(path);return h.add(path,text);};h.app.workspace.getLeaf=()=>({openFile:async file=>{opened.push(file.path);}});
  await h.plugin.onload();const command=h.plugin.commands.find(item=>item.id==='make-sources-base');assert.equal(command.name,'Make a Base of everything annotated');
  const before=Notice.messages.length;await h.plugin.makeSourcesBase();
  assert.deepEqual(made,['Annotated sources.base']);assert.deepEqual(opened,['Annotated sources.base']);assert.match(h.contents.get('Annotated sources.base'),/^filters:\n  and:\n    - '!note\["annotation-target"\]\.isEmpty\(\)'\n/);assert.match(Notice.messages[before],/Annotated sources\.base made/);
  // The reader's own changes to it stay: a second run opens it and writes nothing.
  h.contents.set('Annotated sources.base','views: mine');await h.plugin.makeSourcesBase();
  assert.deepEqual(made,['Annotated sources.base']);assert.deepEqual(opened,['Annotated sources.base','Annotated sources.base']);assert.equal(h.contents.get('Annotated sources.base'),'views: mine');assert.equal(Notice.messages.length,before+1);
 }finally{h.dispose();}
});
test('with a second property, the near-miss notice names both, and the button renames to the property new notes are written with, or to the second property it nearly is',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{h.app.fileManager={processFrontMatter:async(file,change)=>{const meta=h.metadata.get(file.path)||{frontmatter:{}};meta.frontmatter={...meta.frontmatter};change(meta.frontmatter);h.metadata.set(file.path,meta);}};
  h.plugin.manifest={id:'obsidian-annotator'};h.add('Paper.pdf');await h.plugin.onload();h.plugin.autoOpen=false;
  const open=note=>{const leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async()=>{},setViewState:async()=>{}},view=new MarkdownView(leaf);view.file=note;leaf.view=view;h.app.workspace.getMostRecentLeaf=()=>leaf;h.events.get('file-open')(note);};
  const press=async()=>{Notice.shown.at(-1).message.querySelector('button').click();for(let i=0;i<5;i++)await new Promise(resolve=>setTimeout(resolve,0));};
  h.plugin.display={...h.plugin.display,targetAlias:'source',writeTargetAlias:true};
  // Nearly annotation-target: renamed to the property new notes are written with.
  const colon=h.add('Colon.md','',{'annotation-target:':'Paper.pdf',title:'Kept'});let before=Notice.messages.length;open(colon);
  assert.equal(Notice.messages.length,before+1);assert.match(Notice.shown.at(-1).message.textContent,/This note has a property “annotation-target:”\. Annotator reads “annotation-target” or “source”, so no source opens for it\./);
  await press();assert.deepEqual(h.metadata.get(colon.path).frontmatter,{title:'Kept',source:'Paper.pdf'});assert.match(String(Notice.messages.at(-1)),/^The property is now “source”\./);assert.equal(h.plugin.targetKey(colon),'Paper.pdf');
  // Where the note already uses that property for something that is no source, it is not written over: annotation-target.
  const taken=h.add('Taken.md','',{'annotator-target':'Paper.pdf',source:7});open(taken);await press();assert.deepEqual(h.metadata.get(taken.path).frontmatter,{source:7,'annotation-target':'Paper.pdf'});
  // Nearly the second property: renamed to it, whatever new notes are written with.
  h.plugin.display={...h.plugin.display,writeTargetAlias:false};
  const cased=h.add('Cased.md','',{Source:'Paper.pdf'});open(cased);assert.match(Notice.shown.at(-1).message.textContent,/property “Source”/);await press();assert.deepEqual(h.metadata.get(cased.path).frontmatter,{source:'Paper.pdf'});
  // Off, nearly annotation-target: annotation-target, as before.
  const slip=h.add('Slip.md','',{'anotation-target':'Paper.pdf'});open(slip);await press();assert.deepEqual(h.metadata.get(slip.path).frontmatter,{'annotation-target':'Paper.pdf'});
 }finally{h.dispose();}
});
test('a note whose property is nearly annotation-target is told so once, and the button renames the property',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{const writes=[];h.app.fileManager={processFrontMatter:async(file,change)=>{const meta=h.metadata.get(file.path)||{frontmatter:{}};meta.frontmatter={...meta.frontmatter};change(meta.frontmatter);h.metadata.set(file.path,meta);writes.push(file.path);}};
  h.plugin.manifest={id:'obsidian-annotator'};h.add('Paper.pdf');
  const colon=h.add('Colon.md','Text',{title:'Kept','annotation-target:':'Paper.pdf',tags:['a']}),right=h.add('Right.md','',{'annotation-target':'Paper.pdf'}),plain=h.add('Plain.md','',{title:'No target'}),other=h.add('Other.md','',{'annotation-target-type':'pdf','annotation-progress':'3/9'}),inline=h.add('Inline.md','annotation-target:: [[Paper.pdf]]',{'annotator-target':'Paper.pdf'});
  await h.plugin.onload();h.plugin.autoOpen=false;
  const open=note=>{const leaf={app:h.app,contentEl:h.dom.window.document.createElement('div'),openFile:async()=>{},setViewState:async()=>{}},view=new MarkdownView(leaf);view.file=note;leaf.view=view;h.app.workspace.getMostRecentLeaf=()=>leaf;h.events.get('file-open')(note);};
  const before=Notice.messages.length,said=()=>Notice.messages.slice(before);
  // Notes with their target, with none, or with the reader's other properties: nothing is said.
  for(const note of [right,plain,other])open(note);assert.equal(said().length,0);
  // A target given by a Dataview field in the text is a target, whatever the properties say.
  h.app.plugins={getPlugin:name=>name==='dataview'?{api:{page:path=>path==='Inline.md'?{'annotation-target':{path:'Paper.pdf'}}:{}}}:null};open(inline);assert.equal(said().length,0);h.app.plugins={getPlugin:()=>null};
  open(colon);assert.equal(said().length,1);
  const message=said()[0];assert.match(message.textContent,/This note has a property “annotation-target:”\. Annotator reads “annotation-target”/);
  const button=message.querySelector('button');assert.equal(button.textContent,'Rename the property');
  // Said once for a note, however often it is opened.
  open(colon);open(colon);assert.equal(said().length,1);
  button.onclick();for(let turn=0;turn<5;turn++)await Promise.resolve();
  assert.deepEqual(writes,['Colon.md']);assert.deepEqual(h.metadata.get('Colon.md').frontmatter,{title:'Kept',tags:['a'],'annotation-target':'Paper.pdf'});assert.equal(h.contents.get('Colon.md'),'Text');
  assert.match(said()[1],/The property is now “annotation-target”/);
  // Pressed again after the note was put right: nothing is written over.
  h.metadata.set('Colon.md',{frontmatter:{'annotation-target':'Other.pdf','annotation-target:':'Paper.pdf'}});button.onclick();for(let turn=0;turn<5;turn++)await Promise.resolve();
  assert.deepEqual(h.metadata.get('Colon.md').frontmatter,{'annotation-target':'Other.pdf','annotation-target:':'Paper.pdf'});assert.match(said()[2],/Nothing to rename/);
 }finally{h.dispose();}
});
test('where the reader was is written to the note on leaving a source, only when asked, only when it changed, and never by making a note',async()=>{
 const h=host();try{const writes=[];h.app.fileManager={processFrontMatter:async(file,change)=>{const meta=h.metadata.get(file.path)||{frontmatter:{}};meta.frontmatter={...meta.frontmatter};change(meta.frontmatter);h.metadata.set(file.path,meta);writes.push([file.path,meta.frontmatter['annotation-progress']]);}};
  const note=h.add('paper.pdf.annotations.md','',{'annotation-target':'paper.pdf'});h.plugin.notes.set('paper.pdf',{note,records:[]});
  const pdf={whereabouts:()=>'12/340'},settle=()=>new Promise(resolve=>setTimeout(resolve,0));
  // Off by default: nothing is written.
  assert.equal(h.plugin.display.progressProperty,false);h.plugin.leaving('paper.pdf',pdf);await settle();assert.deepEqual(writes,[]);
  await h.plugin.setDisplay({progressProperty:true});
  h.plugin.leaving('paper.pdf',pdf);await settle();assert.deepEqual(writes,[['paper.pdf.annotations.md','12/340']]);assert.equal(h.metadata.get(note.path).frontmatter['annotation-target'],'paper.pdf');
  // The same place again writes nothing; another place writes once.
  h.plugin.leaving('paper.pdf',pdf);await settle();assert.equal(writes.length,1);h.plugin.leaving('paper.pdf',{whereabouts:()=>'40/340'});await settle();assert.deepEqual(writes.at(-1),['paper.pdf.annotations.md','40/340']);
  // A source without a note, a reader that cannot say where it is, or one that throws: nothing, and no note is made.
  h.plugin.leaving('other.pdf',pdf);h.plugin.leaving('paper.pdf',{whereabouts:()=>''});h.plugin.leaving('paper.pdf',{});h.plugin.leaving('paper.pdf',{whereabouts(){throw new Error('gone');}});await settle();assert.equal(writes.length,2);assert.equal(h.files.has('other.pdf.annotations.md'),false);
  // A note that cannot take the property is left as it is, without an error reaching the reader.
  h.app.fileManager.processFrontMatter=async()=>{throw new Error('locked');};h.plugin.leaving('paper.pdf',{whereabouts:()=>'41/340'});await settle();
 }finally{h.dispose();}
});
test('reading full screen: the app\'s bars step aside while a source is read, a button brings them back, and it ends when the reader goes elsewhere or the plugin unloads',async()=>{
 const h=host();try{await h.plugin.onload();const doc=h.dom.window.document,body=doc.body,exit=()=>doc.querySelector('.annotator-fullscreen-exit');
  assert.equal(h.plugin.readingFullscreen,false);assert.equal(exit(),null);
  h.plugin.toggleReadingFullscreen();assert.ok(body.classList.contains('annotator-reading-fullscreen'));assert.equal(exit().getAttribute('aria-label'),'Leave full screen');assert.equal(exit().tagName,'BUTTON');
  // Asked for twice, there is still one way out.
  h.plugin.toggleReadingFullscreen(true);assert.equal(doc.querySelectorAll('.annotator-fullscreen-exit').length,1);
  exit().click();assert.equal(h.plugin.readingFullscreen,false);assert.equal(exit(),null);
  // Unloading leaves nothing behind.
  h.plugin.toggleReadingFullscreen(true);for(const fn of h.plugin.cleanups.splice(0).reverse())fn();assert.equal(body.classList.contains('annotator-reading-fullscreen'),false);assert.equal(exit(),null);
 }finally{h.dispose();}
});
test('an HTML file in the vault is read as a reading copy made from it, beside it, tied to the note that names it; opening again makes no second copy',async()=>{
 const h=host();try{await h.plugin.onload();h.app.vault.getFiles=()=>[...h.files.values()];
  const page=h.add('Clippings/Saved page.html','<!DOCTYPE html><!-- saved from url=(0027)https://example.org/article --><html><head><title>Saved page</title></head><body><article><h1>Saved page</h1><p>The words of the saved page.</p></article></body></html>');page.stat.size=300;page.name='Saved page.html';
  const note=h.add('Notes/Saved page notes.md','Original prose\n',{'annotation-target':'[[Clippings/Saved page.html]]'});
  h.app.metadataCache.getFirstLinkpathDest=path=>h.files.get(path)||null;
  const created=[];h.app.vault.create=async(path,text)=>{created.push(path);const front=/^---\n([\s\S]*?)\n---/.exec(text),meta={};if(front)for(const line of front[1].split('\n')){const at=line.indexOf(':');if(at>0){let value=line.slice(at+1).trim();try{value=JSON.parse(value);}catch{}meta[line.slice(0,at)]=value;}}return h.add(path,text,meta);};
  assert.equal(h.plugin.targetKey(note),page.path);
  await h.plugin.openNoteTarget(note);
  assert.deepEqual(created,['Clippings/Saved page (reading copy).source.json','Clippings/Saved page (reading copy).md']);
  const copy=h.files.get('Clippings/Saved page (reading copy).md'),meta=h.metadata.get(copy.path).frontmatter;
  assert.equal(meta['annotator-snapshot'],1);assert.equal(meta.source,'https://example.org/article');assert.equal(meta['annotator-source-file'],page.path);assert.match(h.contents.get(copy.path),/The words of the saved page\./);
  // The copy is what opens, with the note's annotations; the HTML file and the note are as they were.
  assert.equal(h.opened.at(-1).file,copy);assert.equal(h.plugin.data.associations[copy.path],note.path);assert.equal(h.plugin.noteMatchesSource(note,copy.path),true);
  assert.match(h.contents.get(page.path),/^<!DOCTYPE html>/);assert.equal(h.contents.get(note.path),'Original prose\n');
  // Again: the same copy, nothing new made.
  h.app.vault.getMarkdownFiles=()=>[...h.files.values()].filter(file=>file.extension==='md');await h.plugin.openNoteTarget(note);assert.equal(created.length,2);assert.equal(h.opened.at(-1).file,copy);
  // Another note does not get this copy by naming something else.
  const other=h.add('Notes/Other.md','',{'annotation-target':'other.pdf'});assert.equal(h.plugin.noteMatchesSource(other,copy.path),false);
 }finally{h.dispose();}
});
test('a target that leads nowhere says what was looked for and where, and what to do (issue 352)',async()=>{
 const h=host();try{await h.plugin.onload();h.app.metadataCache.getFirstLinkpathDest=()=>null;
  const open=async note=>{try{await h.plugin.openNoteTarget(note);return '';}catch(error){return String(error.message||error);}};
  const missing=h.add('a.md','',{'annotation-target':'Papers/No such paper.pdf'});
  assert.equal(await open(missing),'The annotation-target "Papers/No such paper.pdf" was not found in the vault. Check the name, or set "Default target folders" in the settings to where your sources are kept.');
  h.plugin.customDefaultPath='Library\nD:\\Books\\';assert.match(await open(missing),/\(also looked for "Library\/Papers\/No such paper\.pdf", "D:\\Books\\Papers\/No such paper\.pdf"\)/);
  // A default folder written for another kind of computer is passed over, so one synced setting serves both: here a Windows drive on a computer that is not Windows, then one of its own.
  Platform.isWin=false;h.plugin.customDefaultPath='D:\\Books\\\n/Users/me/Library';assert.equal(h.plugin.targetKey(missing),'remote:file:///Users/me/Library/Papers/No%20such%20paper.pdf');
  Platform.isWin=true;assert.equal(h.plugin.targetKey(missing),'remote:file:///D:/Books/Papers/No%20such%20paper.pdf');Platform.isWin=false;
  assert.match(await open(h.add('b.md','',{})),/has no annotation-target property/);
  assert.match(await open(h.add('c.md','',{'annotation-target':'zotero://select/items/ABC'})),/"zotero:\/\/select\/items\/ABC" is not an address the reader can open/);
 }finally{h.dispose();}
});
test('on a tablet the annotations are docked beside the page once, when there is room; undocked, the drawer is never slid over a page that is being opened',async()=>{
 const h=host();try{
  await h.plugin.onload();const shown=[],drawer={isPinned:false,collapsed:true,expand(){this.collapsed=false;},collapse(){this.collapsed=true;},setPinned(value){this.isPinned=value;}};
  h.app.workspace.rightSplit=drawer;h.plugin.openSidebar=async()=>{shown.push(drawer.isPinned);};
  const width=value=>Object.defineProperty(h.app.workspace.containerEl.ownerDocument.defaultView,'innerWidth',{configurable:true,value});
  Platform.isMobile=true;Platform.isPhone=false;
  // Portrait: no room beside the page, and the drawer would cover it.
  width(800);await h.plugin.sidebarForOpened();assert.deepEqual(shown,[]);assert.equal(drawer.isPinned,false);assert.equal(h.plugin.display.tabletDocked,false);
  // Landscape, the first time: docked, and shown docked.
  width(1280);await h.plugin.sidebarForOpened();assert.deepEqual(shown,[true]);assert.equal(drawer.isPinned,true);assert.equal(h.plugin.display.tabletDocked,true);
  // Docked: shown beside every source that is opened, in portrait too.
  width(800);await h.plugin.sidebarForOpened();assert.equal(shown.length,2);
  // The reader undocks it: that choice stands, also for a link to an annotation.
  drawer.isPinned=false;width(1280);await h.plugin.sidebarForOpened();await h.plugin.sidebarForOpened(true);assert.equal(shown.length,2);assert.equal(drawer.isPinned,false);
  // A reader who turned "sidebar on open" off is not given a docked drawer either.
  h.plugin.display.tabletDocked=false;h.plugin.display.sidebarOnOpen=false;await h.plugin.sidebarForOpened();assert.equal(drawer.isPinned,false);assert.equal(shown.length,2);
  // A desktop is as before: the sidebar comes forward, and nothing is docked for anyone.
  Platform.isMobile=false;h.plugin.display.sidebarOnOpen=true;await h.plugin.sidebarForOpened();assert.equal(shown.length,3);assert.equal(drawer.isPinned,false);
 }finally{Platform.isMobile=false;Platform.isPhone=false;h.dispose();}
});
// "Highlight every match": a stand-in PDF whose pages the PDF library gives as runs, one of which ends a line.
function matchPdf(h,pageRuns,{fingerprint='matchfixture',gate=null}={}){
 h.plugin.manifest={id:'obsidian-annotator'};h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 const w=h.dom.window,proto=w.HTMLElement.prototype;proto.empty=function(){this.replaceChildren();};proto.addClass=function(...names){this.classList.add(...names);};proto.setText=function(text){this.textContent=text;};proto.createEl=function(tag,options={}){const el=w.document.createElement(tag);if(options.text)el.textContent=options.text;if(options.cls)el.className=options.cls;for(const[k,v]of Object.entries(options.attr||{}))el.setAttribute(k,v);for(const key of ['type','placeholder','value'])if(options[key])el[key]=options[key];this.append(el);return el;};proto.createDiv=function(options){return this.createEl('div',options);};proto.createSpan=function(options){return this.createEl('span',options);}; Object.getPrototypeOf(proto).setCssStyles = function (styles) { Object.assign(this.style, styles); };
 const pdf=h.add('Papers/Paper.pdf'),pages=pageRuns.map(runs=>({getTextContent:async()=>({items:runs.map(run=>typeof run==='string'?{str:run}:run)})}));
 const leaf=new WorkspaceLeaf();leaf.contentEl=w.document.createElement('div');w.document.body.append(leaf.contentEl);leaf.app=h.app;leaf.view=new FileView(leaf);leaf.view.file=pdf;leaf.view.getViewType=()=>'pdf';leaf.view.getState=()=>({file:pdf.path,page:1});
 leaf.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:[fingerprint],numPages:pages.length,getPage:async n=>{if(gate)await gate;return pages[n-1];}}}}}};
 h.app.workspace.getLeavesOfType=type=>type==='pdf'?[leaf]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};
 h.app.vault.process=async(file,change)=>{const next=change(h.contents.get(file.path));h.contents.set(file.path,next);return next;};h.app.vault.create=async(path,text)=>h.add(path,text,{'annotation-target':'Papers/Paper.pdf'});
 return {pdf,leaf};
}
const settleMatches=async()=>{for(let turn=0;turn<40;turn++)await new Promise(resolve=>setTimeout(resolve,0));};
const quoteOfRow=row=>row.target[0].selector.find(each=>each.type==='TextQuoteSelector').exact;
const lastNotice=(Notice,since)=>{const said=Notice.messages.slice(since).at(-1);return typeof said==='string'?said:said?.textContent||'';};
test('every match of a phrase in a PDF becomes a highlight in one write, across a line end, once; Undo takes back exactly those',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{
  // "machine" ends a line and "translation" begins the next, with no space between them in the page's text.
  const {leaf}=matchPdf(h,[[{str:'Neural machine',hasEOL:true},{str:'translation is studied here. Machine translation, again;',hasEOL:true},{str:'and machinetranslation is one word.'}],['ab '.repeat(600)]]);
  await h.plugin.onload();h.plugin.bindSources();await settleMatches();const binding=h.plugin.bindings.get(leaf.view);await binding.host.loading;await settleMatches();const key='Papers/Paper.pdf';
  // Counting changes nothing and makes no note.
  assert.deepEqual(await h.plugin.countMatches(key,'machine translation',{}),{state:'found',fresh:2,already:0,parts:1,over:false});
  assert.deepEqual(await h.plugin.countMatches(key,'Machine translation',{exactCase:true}),{state:'found',fresh:1,already:0,parts:1,over:false});
  assert.deepEqual(await h.plugin.countMatches(key,'a',{}),{state:'found',fresh:0,already:0,parts:0,over:false});
  assert.equal([...h.files.keys()].some(path=>path.endsWith('.md')),false);
  // One highlight made first, to see that nothing else is touched.
  assert.equal((await h.plugin.highlightMatches(key,{query:'studied',options:{},ink:'yellow',tags:[],note:''})).length,1);
  // The note ends right after its last annotation, as one written by hand or by an older version does: Undo must give back that, not a blank line more.
  const note=h.plugin.notes.get(key).note;h.contents.set(note.path,h.contents.get(note.path).replace(/\n+$/,'\n'));await h.plugin.loadNote(key);
  const first=h.contents.get(note.path),firstRecords=h.plugin.notes.get(key).records.map(row=>row.id);assert.ok(!first.endsWith('\n\n'));
  let writes=0;const process=h.app.vault.process;h.app.vault.process=async(...args)=>{writes++;return process(...args);};
  const since=Notice.messages.length,made=await h.plugin.highlightMatches(key,{query:'  machine translation ',options:{},ink:'blue',tags:['method','MT'],note:'Coded as MT.'});
  assert.equal(made.length,2);assert.equal(writes,1,'all of them in one write');
  const rows=h.plugin.notes.get(key).records.filter(row=>made.includes(row.id));
  assert.deepEqual(rows.map(quoteOfRow),['machinetranslation','Machine translation']);
  for(const row of rows){assert.equal(row.color,'blue');assert.deepEqual(row.tags,['method','MT']);assert.equal(row.text,'Coded as MT.');assert.equal(row.nativePdf.page,1);assert.ok(Array.isArray(binding.host.matches.get(row.id)),'each is placed by the reader like any highlight');}
  const position=rows[0].target[0].selector.find(each=>each.type==='TextPositionSelector');assert.deepEqual([position.start,position.end],[7,25]);
  assert.equal(h.plugin.lastInk,'blue','the ink chosen is remembered for the next highlight');
  const done=Notice.messages.slice(since).find(each=>typeof each!=='string'&&/highlighted\./.test(each.textContent));assert.equal(done.textContent,'2 matches of “machine translation” highlighted.Undo');
  // Again: what is highlighted already is not made again.
  assert.deepEqual(await h.plugin.countMatches(key,'machine translation',{}),{state:'found',fresh:0,already:2,parts:0,over:false});
  const again=Notice.messages.length,afterMade=h.contents.get(note.path);assert.deepEqual(await h.plugin.highlightMatches(key,{query:'machine translation',options:{},ink:'blue',tags:[],note:''}),[]);
  assert.equal(h.contents.get(note.path),afterMade);assert.match(lastNotice(Notice,again),/Every match of “machine translation” is highlighted already/);
  // Undo: those two go, in one write, and the note is what it was before them.
  writes=0;done.querySelector('button').click();await settleMatches();
  assert.equal(writes,1);assert.equal(h.contents.get(note.path),first);assert.deepEqual(h.plugin.notes.get(key).records.map(row=>row.id),firstRecords);assert.match(lastNotice(Notice,again),/^2 highlights removed\.$/);
  // A highlight worked on since is the reader's own and is kept.
  const twice=await h.plugin.highlightMatches(key,{query:'machine translation',options:{},ink:'yellow',tags:[],note:''});assert.equal(twice.length,2);
  h.plugin.editAnnotation(key,h.plugin.notes.get(key).records.find(row=>row.id===twice[1]));h.plugin.updateComment('Kept: this one matters.');await h.plugin.save();
  assert.equal(await h.plugin.undoMatches(key,twice,{text:'',tags:[],ink:'yellow'}),1);assert.match(lastNotice(Notice,again),/1 highlight removed\. 1 was changed since and was kept\./);
  assert.deepEqual(h.plugin.notes.get(key).records.map(row=>row.id),[...firstRecords,twice[1]]);
  // Too common: said, and nothing is done.
  assert.deepEqual(await h.plugin.countMatches(key,'ab',{}),{state:'found',fresh:500,already:0,parts:1,over:true});
  const before=h.contents.get(note.path),limit=Notice.messages.length;assert.deepEqual(await h.plugin.highlightMatches(key,{query:'ab',options:{},ink:'yellow',tags:[],note:''}),[]);
  assert.equal(h.contents.get(note.path),before);assert.match(lastNotice(Notice,limit),/more than 500 places: too many to highlight in one step\. Nothing was highlighted\./);
  // Nothing at all, and words too short to look for, change nothing.
  assert.deepEqual(await h.plugin.highlightMatches(key,{query:'zebra crossing',options:{},ink:'yellow',tags:[],note:''}),[]);assert.match(lastNotice(Notice,limit),/No match of “zebra crossing” here/);
  assert.deepEqual(await h.plugin.highlightMatches(key,{query:' x ',options:{},ink:'yellow',tags:[],note:''}),[]);assert.equal(h.contents.get(note.path),before);
 }finally{h.dispose();}
});
test('the dialog counts as the reader types, says while the text is still being read, offers the six inks, and its button says what it will do',async()=>{
 const {EveryMatchModal,Menu,matchStatus}=await import('./.generated/plugin-boundary.mjs');
 const h=host();let release;const gate=new Promise(resolve=>{release=resolve;});
 let dialog=null;const open=EveryMatchModal.prototype.open,close=EveryMatchModal.prototype.close;
 EveryMatchModal.prototype.open=function(){dialog=this;this.contentEl=h.dom.window.document.createElement('div');this.modalEl=h.dom.window.document.createElement('div');this.modalEl.addClass=(...names)=>this.modalEl.classList.add(...names);this.modalEl.append(this.contentEl);h.dom.window.document.body.append(this.modalEl);this.onOpen();};
 EveryMatchModal.prototype.close=function(){if(dialog===this)dialog=null;this.modalEl.remove();this.onClose();};
 try{
  const {leaf}=matchPdf(h,[[{str:'Neural machine',hasEOL:true},{str:'translation is studied here. Machine translation, again.'}]],{gate});
  await h.plugin.onload();h.plugin.bindSources();await settleMatches();const binding=h.plugin.bindings.get(leaf.view),key='Papers/Paper.pdf';
  // The selection's words fill the field.
  binding.host.selectedWords=()=>'machine translation';
  h.plugin.commands.find(command=>command.id==='highlight-every-match').callback();
  assert.ok(dialog);assert.ok(dialog.modalEl.classList.contains('annotator-matches'));const body=dialog.contentEl,field=body.querySelector('[aria-label="Words to highlight"]'),status=body.querySelector('.annotator-matches-status'),button=body.querySelector('button.mod-cta');
  assert.equal(field.value,'machine translation');assert.equal(status.getAttribute('role'),'status');
  // The text is still being read: said so, and the button waits.
  await new Promise(resolve=>setTimeout(resolve,30));assert.equal(status.textContent,'Reading the document’s text…');assert.equal(button.disabled,true);
  release();await binding.host.loading;await new Promise(resolve=>setTimeout(resolve,500));
  assert.equal(status.textContent,'2 matches on 1 page.');assert.equal(button.textContent,'Highlight 2 matches');assert.equal(button.disabled,false);
  // The six inks, the remembered one chosen.
  const swatches=[...body.querySelectorAll('.annotator-editor-inks .annotator-ink-swatch')];assert.deepEqual(swatches.map(dot=>dot.dataset.annotatorInk),['yellow','orange','pink','purple','blue','green']);assert.deepEqual(swatches.filter(dot=>dot.classList.contains('is-current')).map(dot=>dot.dataset.annotatorInk),['yellow']);
  swatches[5].click();assert.equal(swatches[5].getAttribute('aria-pressed'),'true');assert.equal(swatches[0].getAttribute('aria-pressed'),'false');
  // Typing counts again after a pause; one letter is not looked for.
  field.value='M';field.dispatchEvent(new h.dom.window.Event('input'));assert.equal(button.disabled,true);assert.equal(status.textContent,'Type at least two letters.');
  field.value='Machine translation';field.dispatchEvent(new h.dom.window.Event('input'));await new Promise(resolve=>setTimeout(resolve,400));assert.equal(button.textContent,'Highlight 2 matches');
  // Match case narrows it, as soon as the toggle is changed.
  const toggles=[...body.querySelectorAll('.checkbox-container')];assert.equal(toggles.length,2);toggles[1].click();await new Promise(resolve=>setTimeout(resolve,50));assert.equal(status.textContent,'1 match on 1 page.');assert.equal(button.textContent,'Highlight 1 match');
  const tags=body.querySelector('[aria-label="Tags for every highlight"]'),note=body.querySelector('[aria-label="Note for every highlight"]');
  tags.value='method, MT, method';tags.dispatchEvent(new h.dom.window.Event('input'));note.value='  Coded.  ';note.dispatchEvent(new h.dom.window.Event('input'));
  button.click();assert.equal(dialog,null,'the dialog closes');await settleMatches();
  const rows=h.plugin.notes.get(key).records;assert.deepEqual(rows.map(quoteOfRow),['Machine translation']);assert.deepEqual(rows[0].tags,['method','MT']);assert.equal(rows[0].text,'Coded.');assert.equal(rows[0].color,'green');
  // In the sidebar's menu, for this PDF.
  let shown=null;const atPosition=Menu.prototype.showAtPosition,atMouse=Menu.prototype.showAtMouseEvent;Menu.prototype.showAtPosition=Menu.prototype.showAtMouseEvent=function(){shown=this;return this;};
  try{const content=h.dom.window.document.createElement('div');h.dom.window.document.body.append(content);h.plugin.currentFile=key;const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);view.show();content.querySelector('[aria-label="More actions"]').click();
   const item=shown.items.find(each=>each.title==='Highlight every match…');assert.ok(item);item.run();assert.ok(dialog);assert.equal(dialog.contentEl.querySelector('[aria-label="Words to highlight"]').value,'machine translation');dialog.close();}
  finally{Menu.prototype.showAtPosition=atPosition;Menu.prototype.showAtMouseEvent=atMouse;}
  // What the count line says about too many, and about a book.
  assert.equal(matchStatus('pdf',{state:'found',fresh:500,already:0,parts:3,over:true}),'More than 500 matches. That is too many to highlight in one step: try a longer phrase, whole words or matching case.');
  assert.equal(matchStatus('book',{state:'found',fresh:3,already:1,parts:2,over:false}),'3 matches in 2 chapters. 1 more is highlighted already.');
  assert.equal(matchStatus('book',{state:'found',fresh:0,already:0,parts:0,over:false}),'No match in this book.');
 }finally{EveryMatchModal.prototype.open=open;EveryMatchModal.prototype.close=close;h.dispose();}
});
test('highlighting every match refuses politely where it cannot work: nothing open, a scan, a web page, a video',async()=>{
 const {Notice,EveryMatchModal}=await import('./.generated/plugin-boundary.mjs');
 let opened=0;const open=EveryMatchModal.prototype.open;EveryMatchModal.prototype.open=function(){opened++;};
 try{
  {const h=host();try{await h.plugin.onload();const since=Notice.messages.length;h.plugin.commands.find(command=>command.id==='highlight-every-match').callback();assert.match(lastNotice(Notice,since),/Open a PDF or a book to highlight every match/);
   // A web page has a reader but no pages to look through.
   const view={getViewType:()=>'webviewer'};h.plugin.bindings.set(view,{host:{kind:'web',setAnnotations(){},dispose(){}},file:'web:https://example.org/',owner:'o'});h.plugin.highlightEveryMatch('web:https://example.org/');assert.match(lastNotice(Notice,since),/web pages are not looked through yet/);
   assert.equal(h.plugin.canHighlightMatches('web:https://example.org/'),false);
   // A video.
   h.app.workspace.getMostRecentLeaf=()=>({view:Object.create(VideoView.prototype)});h.plugin.highlightEveryMatch();assert.match(lastNotice(Notice,since),/A video has no text to look through/);
   h.plugin.bindings.delete(view);
  }finally{h.dispose();}}
  // A PDF that is pictures of pages.
  {const h=host();try{const {leaf}=matchPdf(h,[[''],[' ']]);await h.plugin.onload();h.plugin.bindSources();await settleMatches();await h.plugin.bindings.get(leaf.view).host.loading;await settleMatches();
   const since=Notice.messages.length;h.plugin.highlightEveryMatch('Papers/Paper.pdf');assert.match(lastNotice(Notice,since),/This PDF has no text to look through: its pages are pictures \(a scan\)/);assert.equal(h.plugin.canHighlightMatches('Papers/Paper.pdf'),true);}finally{h.dispose();}}
  assert.equal(opened,0);
 }finally{EveryMatchModal.prototype.open=open;}
});
test('the first highlight of a source is saved although the host has not indexed the note that was just made for it',async()=>{
 const h=host();const {readAll}=await import('./.generated/codec.mjs');
 try{
 const pdf=h.add('Scan (searchable).pdf');h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 class Leaf extends WorkspaceLeaf{constructor(){super();this.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(this.contentEl);this.app=h.app;this.view=new FileView(this);this.view.file=pdf;this.view.getViewType=()=>'pdf';this.view.getState=()=>({file:pdf.path});this.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['freshnote'],numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:'Test PDF passage'}]})})}}}}};}async openFile(file){this.view.file=file;}}
 const leaf=new Leaf();h.app.workspace.getLeavesOfType=type=>type==='pdf'?[leaf]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.getLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};
 h.app.vault.process=async(file,change)=>h.contents.set(file.path,change(h.contents.get(file.path)));
 // As the host does it: a new note is a file at once, and is indexed (its properties readable) only a moment later.
 const unindexed=[];h.app.vault.create=async(path,text)=>{const file=new TFile(path);h.files.set(path,file);h.contents.set(path,text);unindexed.push(file);return file;};
 const index=()=>{for(const file of unindexed.splice(0))h.metadata.set(file.path,{frontmatter:{'annotation-target':/annotation-target: "?([^"\n]+)"?/.exec(h.contents.get(file.path))?.[1]}});};
 await h.plugin.onload();h.plugin.bindSources();await Promise.all([...h.plugin.bindings.values()].map(binding=>binding.host.loading));
 const binding=h.plugin.bindings.get(leaf.view),capture={file:pdf.path,exact:'PDF',prefix:'Test ',suffix:' passage',page:1,start:5,end:8,revision:`${pdf.path}:1:0:${binding.host.generation}`,nativeOwner:binding.owner};
 await h.plugin.beginCapture(capture,'annotate');h.plugin.updateComment('The first note on this source');await h.plugin.save();
 const note=h.files.get('Scan (searchable).pdf.annotations.md');assert.ok(note,'the note was made');assert.equal(h.metadata.get(note.path),undefined,'and the host had not indexed it when the highlight was saved');
 const rows=readAll(h.contents.get(note.path));assert.equal(rows.length,1);assert.equal(rows[0].text,'The first note on this source');assert.equal(h.plugin.editMode,false,'nothing is left unsaved');
 // A second highlight before the index, and one after it, go into the same note.
 await h.plugin.beginCapture({...capture,exact:'passage',prefix:'Test PDF ',suffix:'',start:9,end:16},'annotate');h.plugin.updateComment('Second');await h.plugin.save();assert.equal(readAll(h.contents.get(note.path)).length,2);
 index();assert.equal(h.metadata.get(note.path).frontmatter['annotation-target'],'Scan (searchable).pdf');
 await h.plugin.beginCapture({...capture,exact:'Test',prefix:'',suffix:' PDF passage',start:0,end:4},'annotate');h.plugin.updateComment('Third');await h.plugin.save();assert.equal(readAll(h.contents.get(note.path)).length,3);
 // Once indexed, the note speaks for itself: pointed at another source, it is no longer this one's.
 h.metadata.get(note.path).frontmatter['annotation-target']='Another.pdf';const before=h.contents.get(note.path);
 await h.plugin.beginCapture({...capture,exact:'PDF',prefix:'Test ',suffix:' passage',start:5,end:8},'annotate');h.plugin.updateComment('Not saved here');await h.plugin.save();assert.equal(h.contents.get(note.path),before);assert.equal(h.plugin.comment,'Not saved here','the draft is kept');
 }finally{h.dispose();}
});
test('a source that was deleted and is there again under its name can be annotated again',async()=>{
 const h=host();const {readAll}=await import('./.generated/codec.mjs');
 try{
 let pdf=h.add('Scan (searchable).pdf');h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 class Leaf extends WorkspaceLeaf{constructor(){super();this.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(this.contentEl);this.app=h.app;this.view=new FileView(this);this.view.file=pdf;this.view.getViewType=()=>'pdf';this.view.getState=()=>({file:pdf.path});this.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['putback'],numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:'Test PDF passage'}]})})}}}}};}async openFile(file){this.view.file=file;}}
 const leaf=new Leaf();h.app.workspace.getLeavesOfType=type=>type==='pdf'?[leaf]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.getLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};
 h.app.vault.process=async(file,change)=>h.contents.set(file.path,change(h.contents.get(file.path)));h.app.vault.create=async(path,text)=>h.add(path,text,{'annotation-target':pdf.path});
 await h.plugin.onload();h.plugin.bindSources();await h.plugin.loadNote(pdf.path);
 // The file goes: the source is said to be gone.
 h.files.delete(pdf.path);h.events.get('vault:delete')(pdf);assert.match(h.plugin.notes.get(pdf.path).error,/deleted/);
 // A file of that name is written again (a new searchable copy, the PDF put back): it is read afresh, and takes a highlight.
 pdf=h.add('Scan (searchable).pdf');leaf.view.file=pdf;h.events.get('vault:create')(pdf);await Promise.all([...h.plugin.loads.values()]);await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(h.plugin.notes.get(pdf.path).error,undefined);
 h.plugin.bindSources();await Promise.all([...h.plugin.bindings.values()].map(binding=>binding.host.loading));
 const binding=h.plugin.bindings.get(leaf.view);await h.plugin.beginCapture({file:pdf.path,exact:'PDF',prefix:'Test ',suffix:' passage',page:1,start:5,end:8,revision:`${pdf.path}:1:0:${binding.host.generation}`,nativeOwner:binding.owner},'annotate');h.plugin.updateComment('On the file that came back');await h.plugin.save();
 assert.equal(readAll(h.contents.get('Scan (searchable).pdf.annotations.md'))[0].text,'On the file that came back');
 // A file of another name coming into the vault changes nothing for it.
 h.events.get('vault:create')(h.add('Other.pdf'));assert.equal(h.plugin.notes.get(pdf.path).error,undefined);
 }finally{h.dispose();}
});
test('the recogniser\'s dialog says what it will do, which pages a choice comes to, and when its button may be pressed',()=>{
 const languages=[{code:'eng',name:'English'},{code:'swe',name:'Swedish'}],fetch={lines:['The recogniser (1.8 MB)','Swedish (2.5 MB)'],hosts:['github.com'],total:'4.3 MB'};
 const question={what:'pages',copy:'Scan (searchable).pdf',current:3,without:[1,2,3,7],little:[5],languages,needs:code=>code==='swe'?fetch:null,kept:code=>code==='eng'?2:0,phone:false};
 assert.match(scanIntroduction(question),/saved in a copy, Scan \(searchable\)\.pdf, beside the PDF; the PDF itself is not changed\.$/);
 assert.match(scanIntroduction({...question,copy:null}),/This PDF is a searchable copy already: the words are added to it\.$/);
 assert.match(scanIntroduction({what:'again',copy:null,without:[1,2],before:'English'}),/^Reads the 2 pages of this copy that were read in English again/);assert.match(scanIntroduction({what:'again',copy:null,without:[4],before:'English'}),/the 1 page of this copy that was read/);
 assert.match(scanIntroduction({what:'area',copy:null,without:[4]}),/^Reads the words in the marked area/);
 // Which pages a choice comes to: the one in view, all on offer, or those in a range given either way round.
 assert.deepEqual(chosenPages([1,2,3,7],'this',3,0,0),[3]);assert.deepEqual(chosenPages([1,2,3,7],'this',4,0,0),[]);assert.deepEqual(chosenPages([1,2,3,7],'all',3,0,0),[1,2,3,7]);assert.deepEqual(chosenPages([1,2,3,7],'range',3,2,7),[2,3,7]);assert.deepEqual(chosenPages([1,2,3,7],'range',3,7,2),[2,3,7]);assert.deepEqual(chosenPages([1,2,3,7],'range',3,4,6),[]);
 // Nothing to fetch: it says so, and pages read before the app was closed are named.
 assert.deepEqual(scanStanding(question,'eng',[1,2,3,7],false),{needs:'Everything it needs is on this device.',caution:'2 pages read before the app was last closed are kept and will not be read again.',button:'Recognise',ready:true});
 // Something to fetch: each file, the total and the host, and a button that says it downloads.
 assert.deepEqual(scanStanding(question,'swe',[1],false),{needs:'Needs, once: The recogniser (1.8 MB) and Swedish (2.5 MB) (4.3 MB in all), from github.com. Kept in the plugin\u2019s folder and checked before every use.'.replace('\u2019',"'"),caution:'',button:'Download and recognise',ready:true});
 // No page chosen: the button cannot be pressed, and why.
 assert.deepEqual([scanStanding(question,'eng',[],true).caution,scanStanding(question,'eng',[],true).ready],['No page to read lies in that range.',false]);assert.equal(scanStanding(question,'eng',[],false).caution,'There is no page to read.');assert.equal(scanStanding(question,'',[1],false).ready,false);
 // A phone is warned before a long run.
 assert.match(scanStanding({...question,phone:true,kept:()=>0},'eng',[1,2,3,4,5,6],false).caution,/^Reading 6 pages takes a phone a long while/);assert.equal(scanStanding({...question,phone:true,kept:()=>0},'eng',[1,2],false).caution,'');
 // Reading again in the language it was read in is no reading again.
 const again={...question,what:'again',copy:null,before:'English'};assert.deepEqual([scanStanding(again,'eng',[1],false).ready,scanStanding(again,'eng',[1],false).caution],[false,'The pages were read in English already.']);assert.deepEqual([scanStanding(again,'swe',[1],false).ready,scanStanding(again,'swe',[1],false).button],[true,'Download and recognise again']);
});
test('recognising a PDF whose searchable copy has the words of every scanned page already says so instead of reading them again',async()=>{
 const h=host();const {readFileSync}=await import('node:fs'),{searchablePdf}=await import('./.generated/readers/pdf-searchable.js');
 const fixture=new Uint8Array(readFileSync(new URL('./support/fixtures/scanned-pages.pdf',import.meta.url))),geometry=JSON.parse(readFileSync(new URL('./support/fixtures/scanned-pages.geometry.json',import.meta.url),'utf8'));
 const copyBytes=searchablePdf(fixture,geometry.pages.map(page=>({page:page.page-1,language:'eng',lines:page.lines}))).bytes;
 // The recogniser is there to be had: a worker, a canvas a worker can draw on, WebAssembly (Node's has SIMD).
 const had={Worker:globalThis.Worker,OffscreenCanvas:globalThis.OffscreenCanvas};globalThis.Worker=function(){};globalThis.OffscreenCanvas=function(){};
 // Fragments as Obsidian makes them: here, their words.
 globalThis.createFragment=build=>{const fragment=h.dom.window.document.createDocumentFragment();const el=h.dom.window.document.createElement('div');fragment.append(el);const make=(tag,options={})=>{const node=h.dom.window.document.createElement(tag);if(options.text)node.textContent=options.text;el.append(node);node.createEl=make;return node;};fragment.createDiv=options=>make('div',options);fragment.createEl=make;build(fragment);return fragment.textContent;};
 try{
 const pdf=h.add('Scans/Scan.pdf');h.binaries.set(pdf.path,fixture.buffer.slice(0));const copy=h.add('Scans/Scan (searchable).pdf');h.binaries.set(copy.path,copyBytes.buffer.slice(0));pdf.parent={path:'Scans'};copy.parent={path:'Scans'};
 h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 const texts=['','','A page with its own text'];
 class Leaf extends WorkspaceLeaf{constructor(){super();this.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(this.contentEl);this.app=h.app;this.view=new FileView(this);this.view.file=pdf;this.view.getViewType=()=>'pdf';this.view.getState=()=>({file:pdf.path});this.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['66aecda23c63f309aa46d94a2e028941'],numPages:3,getPage:async n=>({getTextContent:async()=>({items:[{str:texts[n-1]}]}),getOperatorList:async()=>({fnArray:n<3?[85]:[44]})})}}}}};}async openFile(file){this.view.file=file;}}
 const leaf=new Leaf();h.app.workspace.getLeavesOfType=type=>type==='pdf'?[leaf]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.iterateAllLeaves=fn=>{fn(leaf);};
 await h.plugin.onload();h.plugin.bindSources();const binding=h.plugin.bindings.get(leaf.view);await binding.host.loading;await new Promise(resolve=>setTimeout(resolve,20));
 assert.deepEqual(binding.host.pagesWithoutText,[1,2]);assert.equal(h.plugin.canRecogniseText(pdf.path),true);
 Notice.messages.length=0;await h.plugin.recogniseText(pdf.path);
 assert.equal(Notice.messages.length,1);assert.match(String(Notice.messages[0]),/^The copy, Scans\/Scan \(searchable\)\.pdf, has the words of every scanned page already\./);assert.match(String(Notice.messages[0]),/Open the copy$/);
 }finally{globalThis.Worker=had.Worker;globalThis.OffscreenCanvas=had.OffscreenCanvas;delete globalThis.createFragment;h.dispose();}
});
test('a source kept behind a user name and password is downloaded after the reader signs in, and the sign-in is kept only in memory, for that server',async()=>{
 const {SignInModal}=await import('./.generated/plugin-boundary.mjs');const open=SignInModal.prototype.open;
 const h=host();try{
  const url='https://books.example.org/download/5003/pdf/5003.pdf',note=h.add('Book.md','Kept',{'annotation-target':url}),other=h.add('Other.md','',{'annotation-target':'https://books.example.org/download/7/pdf/7.pdf'});
  const right=`Basic ${Buffer.from('reader:sésame','utf8').toString('base64')}`,seen=[];
  globalThis.__annotatorTestRequest=async options=>{seen.push(options.headers?.Authorization||null);return options.headers?.Authorization===right?{status:200,headers:{},arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer}:{status:401,headers:{'WWW-Authenticate':'Basic realm="Calibre library"'},arrayBuffer:new ArrayBuffer(0)};};
  // The reader's answers, one per question: a wrong password first, then the right one.
  const answers=[{user:'reader',password:'wrong'},{user:'reader',password:'sésame'}],questions=[];
  SignInModal.prototype.open=function(){questions.push(this.question);this.answer(answers.shift()??null);};
  await h.plugin.onload();await h.plugin.openNoteTarget(note);
  assert.deepEqual(questions,[{origin:'https://books.example.org',realm:'Calibre library',clear:false,again:false},{origin:'https://books.example.org',realm:'Calibre library',clear:false,again:true}]);
  assert.deepEqual(seen,[null,`Basic ${Buffer.from('reader:wrong','utf8').toString('base64')}`,right]);assert.ok(h.opened[0]?.file.path.startsWith('Annotator sources/'));
  // Nothing of it is written anywhere: not in the note, not in the plugin's data.
  assert.equal(h.contents.get(note.path),'Kept');const saved=JSON.stringify(h.plugin.data)+JSON.stringify(h.plugin.writes);assert.ok(!saved.includes('sésame')&&!saved.includes(right.slice(6)));
  // Another file from the same server: the sign-in is sent at once, and nothing is asked.
  seen.length=0;await h.plugin.openNoteTarget(other);assert.deepEqual(seen,[right]);assert.equal(questions.length,2);
  // A server that asks for something else than Basic is not asked about; saying no to the question downloads nothing.
  globalThis.__annotatorTestRequest=async()=>({status:401,headers:{'www-authenticate':'Bearer realm="api"'},arrayBuffer:new ArrayBuffer(0)});
  await assert.rejects(h.plugin.sourceBytes('https://api.example.org/a.pdf','pdf'),/answered 401 \(it needs a sign-in the reader does not have\)\. Nothing was downloaded\./);assert.equal(questions.length,2);
  globalThis.__annotatorTestRequest=async()=>({status:401,headers:{'www-authenticate':'Basic realm="x"'},arrayBuffer:new ArrayBuffer(0)});
  await assert.rejects(h.plugin.sourceBytes('http://files.example.org/b.pdf','pdf'),/asks for a user name and password, and none was given\. Nothing was downloaded\./);
  assert.deepEqual(questions.at(-1),{origin:'http://files.example.org',realm:'x',clear:true,again:false});
  // Given, but never right: asked three times at most, then the server's answer is said.
  let asked=0;SignInModal.prototype.open=function(){asked++;this.answer({user:'u',password:'p'});};
  await assert.rejects(h.plugin.sourceBytes('https://wrong.example.org/c.pdf','pdf'),/answered 401/);assert.equal(asked,3);
  // Gone with the plugin.
  h.app.workspace.detachLeavesOfType=()=>{};h.plugin.onunload();assert.equal(h.plugin.signIns.size,0);
 }finally{SignInModal.prototype.open=open;h.dispose();}
});
test('the sign-in dialog: two labelled fields, a warning for an unencrypted address, Enter signs in, and closing is no',async()=>{
 const {SignInModal}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{const w=h.dom.window,proto=w.HTMLElement.prototype;proto.addClass??=function(...names){this.classList.add(...names);};proto.empty??=function(){this.replaceChildren();};
  proto.createEl??=function(tag,options={}){const el=w.document.createElement(tag);if(options.text)el.textContent=options.text;if(options.cls)el.className=options.cls;for(const [k,v] of Object.entries(options.attr||{}))el.setAttribute(k,v);this.append(el);return el;};proto.createDiv??=function(options){return this.createEl('div',options);};
  const show=(question,answer)=>{const modal=new SignInModal(h.app,question,answer),el=w.document.createElement('div');w.document.body.append(el);modal.contentEl=el;modal.modalEl=el;modal.close=()=>modal.onClose();modal.onOpen();return {modal,el};};
  const given=[];let {el}=show({origin:'http://files.example.org',realm:'Files',clear:true,again:false},value=>given.push(value));
  assert.match(el.textContent,/http:\/\/files\.example\.org \("Files"\) asks for a user name and password/);assert.match(el.querySelector('.mod-warning').textContent,/not encrypted/);
  const [user,password]=el.querySelectorAll('input');assert.equal(user.getAttribute('autocomplete'),'username');assert.equal(password.type,'password');
  assert.deepEqual([...el.querySelectorAll('label')].map(label=>[label.textContent,label.htmlFor]),[['User name',user.id],['Password',password.id]]);
  const sign=[...el.querySelectorAll('button')].find(button=>button.textContent==='Sign in');assert.equal(sign.disabled,true,'no user name, no sign-in');
  user.value='reader';user.dispatchEvent(new w.Event('input'));assert.equal(sign.disabled,false);password.value='secret';
  password.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter'}));assert.deepEqual(given,[{user:'reader',password:'secret'}]);assert.equal(user.value,'');assert.equal(password.value,'','nothing of the password stays in the page');
  // Closed without signing in: no. A second try says the first was refused, and an encrypted address has no warning.
  ({el}=show({origin:'https://books.example.org',realm:'',clear:false,again:true},value=>given.push(value)));
  assert.match(el.textContent,/did not accept that user name and password/);assert.equal(el.querySelector('.mod-warning'),null);
  [...el.querySelectorAll('button')].find(button=>button.textContent==='Cancel').click();assert.deepEqual(given.at(-1),null);assert.equal(given.length,2);
 }finally{h.dispose();}
});
// "Open with": the address obsidian://annotator-open, the file Obsidian opened from outside the vault, and the share menu.
const later=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function openHost(){
 const h=host(),store=new Map(),made=[],trashed=[],newNotes={path:'/'};
 h.app.fileManager={getNewFileParent:()=>newNotes,trashFile:async file=>{trashed.push(file.path);h.files.delete(file.path);h.contents.delete(file.path);h.metadata.delete(file.path);}};
 h.app.loadLocalStorage=key=>store.has(key)?structuredClone(store.get(key)):null;h.app.saveLocalStorage=(key,value)=>{store.set(key,structuredClone(value));};
 // A note is made as the vault makes it, and its properties are read as the cache would read them.
 h.app.vault.create=async(path,text)=>{if(h.files.has(path))throw new Error('File already exists.');made.push(path);const target=/^annotation-target: (".*")$/m.exec(text),file=h.add(path,text,{});
  // As in Obsidian, the properties of a note just written are read a moment later, not at once.
  h.metadata.delete(path);setTimeout(()=>h.metadata.set(path,{frontmatter:target?{'annotation-target':JSON.parse(target[1])}:{}}),60);return file;};
 h.app.vault.getFiles=()=>[...h.files.values()].filter(file=>file instanceof TFile);
 const fire=async params=>{h.plugin.protocolHandlers.get('annotator-open')({action:'annotator-open',...params});await h.plugin.openQueue.idle();};
 return Object.assign(h,{store,made,trashed,newNotes,fire});
}
test('an address opens a PDF or book of the vault, waits for one just put there, and opens nothing else',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=openHost();try{h.plugin.manifest={id:'obsidian-annotator'};
  const pdf=h.add('Papers/Paper.pdf'),book=h.add('Books/Book.epub');h.add('Notes/Note.md','private');h.add('.obsidian/hidden.pdf');h.files.set('Folder.pdf',{path:'Folder.pdf'});
  // The handler is there before anything of the plugin has loaded: an address that started Obsidian finds it.
  const loading=h.plugin.onload();assert.equal(typeof h.plugin.protocolHandlers.get('annotator-open'),'function');
  h.plugin.protocolHandlers.get('annotator-open')({action:'annotator-open',file:'Papers/Paper.pdf'});assert.equal(h.opened.length,0);await loading;await h.plugin.openQueue.idle();
  assert.equal(h.opened.length,1);assert.equal(h.opened[0].file,pdf);
  const written=[],write=h.app.vault.adapter.write,binary=h.app.vault.createBinary,create=h.app.vault.create;h.app.vault.adapter.write=async(path,raw)=>{if(!path.endsWith('/data.json'))written.push(path);return write(path,raw);};h.app.vault.createBinary=async(path,bytes)=>{written.push(path);return binary(path,bytes);};h.app.vault.create=async(path,text)=>{written.push(path);return create(path,text);};
  await h.fire({file:'Books/Book.epub',vault:'Some vault',key:'not needed',into:'.obsidian'});assert.equal(h.opened.at(-1).file,book);assert.equal(h.opened.length,2);
  // The same on a phone.
  Platform.isMobile=true;Platform.isPhone=true;await h.fire({file:'Papers/Paper.pdf'});assert.equal(h.opened.length,3);Platform.isMobile=false;Platform.isPhone=false;
  // Anything that is not a PDF or EPUB of the vault is refused, and said; nothing is opened.
  let before=Notice.messages.length;const refused=['Notes/Note.md','.obsidian/hidden.pdf','../Paper.pdf','/etc/Paper.pdf','C:\\Paper.pdf','file:///Paper.pdf','Papers','true'];
  for(const file of refused)await h.fire({file});
  assert.equal(h.opened.length,3);assert.equal(Notice.messages.length-before,refused.length);for(const message of Notice.messages.slice(before))assert.doesNotMatch(String(message),/private|hidden\.pdf/);
  before=Notice.messages.length;await h.fire({file:'Folder.pdf'});assert.match(String(Notice.messages.at(-1)),/a folder, not a file/);await h.fire({});await h.fire({file:'Papers/Paper.pdf',source:'/x/y.pdf'});assert.equal(h.opened.length,3);assert.equal(Notice.messages.length-before,3);
  // A file another program is still putting into the vault is waited for, and opened when it is there.
  h.plugin.openWait={total:2000,step:5};const waited=h.fire({file:'Inbox/Late.pdf'});await later(40);assert.equal(h.opened.length,3);const late=h.add('Inbox/Late.pdf');await waited;assert.equal(h.opened.at(-1).file,late);
  // One that never comes is given up on. The name in the address is the caller's word: it is not repeated.
  h.plugin.openWait={total:60,step:5};before=Notice.messages.length;await h.fire({file:'Inbox/A name someone chose.pdf'});
  const said=Notice.messages.slice(before).map(String);assert.ok(said.some(message=>/Waiting for the file to appear/.test(message)));assert.ok(said.some(message=>/No such file appeared in the vault/.test(message)));assert.equal(said.some(message=>/someone chose/.test(message)),false);assert.equal(h.opened.length,4);
  // A path that differs from the file's only in the case of its letters is that file, when it is the only one.
  await h.fire({file:'papers/PAPER.pdf'});assert.equal(h.opened.at(-1).file,pdf);h.add('papers/paper.pdf');h.add('PAPERS/paper.pdf');h.plugin.openWait={total:20,step:5};await h.fire({file:'Papers/paper.PDF'});assert.equal(h.opened.length,5);
  // A flood is cut off at twenty, and said once.
  before=Notice.messages.length;for(let i=0;i<60;i++)h.plugin.protocolHandlers.get('annotator-open')({action:'annotator-open',file:'Papers/Paper.pdf'});await h.plugin.openQueue.idle();
  assert.equal(h.opened.length,25);assert.equal(Notice.messages.slice(before).filter(message=>/Too many files/.test(String(message))).length,1);
  // None of this wrote anything, in the vault or out of it.
  assert.deepEqual(written,[]);
 }finally{Platform.isMobile=false;Platform.isPhone=false;h.dispose();}
});
test('if another plugin holds the address, Annotator says so and still loads',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=openHost();try{h.plugin.registerObsidianProtocolHandler=()=>{throw new Error('Action "annotator-open" is already registered as a handler.');};
  const before=Notice.messages.length;await h.plugin.onload();assert.ok(Notice.messages.slice(before).some(message=>/Another plugin already answers/.test(String(message))));assert.ok(h.plugin.commands.some(command=>command.id==='copy-outside-file'));
 }finally{h.dispose();}
});
test('a file outside the vault is copied in by address only with this device\'s key, asked about once for a folder, through a note of its own',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),directory=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'annotator-open-with-host-'))),h=openHost();
 try{h.plugin.manifest={id:'obsidian-annotator'};
  const folder=path.join(directory,'Papers & more'),other=path.join(directory,'Elsewhere');await fs.mkdir(folder);await fs.mkdir(other);
  const first=path.join(folder,'Paper #1 50%.pdf'),second=path.join(folder,'Second.pdf'),third=path.join(folder,'Third.epub'),far=path.join(other,'Far.pdf'),text=path.join(folder,'Not a paper.pdf');
  for(const [file,body] of [[first,'%PDF-1.7 first'],[second,'%PDF-1.7 second'],[far,'%PDF-1.7 far'],[text,'just words, whatever the name says']])await fs.writeFile(file,body);
  const listing=async()=>JSON.stringify([await fs.readdir(folder),await fs.readdir(other),(await fs.readFile(first)).toString(),(await fs.stat(first)).mtimeMs]),untouched=await listing();
  h.app.vault.adapter.getBasePath=()=>'/unrelated/vault';h.add('Second.md','A note of the same name about something else');
  globalThis.__annotatorTestPdfJs=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:1,fingerprints:['x'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Words'}]})})}),destroy:async()=>{}})});
  globalThis.__annotatorTestRequest=async()=>{throw new Error('A file on this computer is never asked of the network');};
  // Every use of the computer's file system is counted, and every question.
  let touched=0;const files=nodeRequire('fs').promises;h.plugin.desktopFileSystem=()=>{touched++;return files;};
  const asked=[];let answer='no';h.plugin.openApproval=async asking=>{asked.push(asking);return answer;};
  await h.plugin.onload();const keyless=()=>Notice.messages.filter(message=>/without this device's key/.test(String(message))).length,start=keyless();
  // No key has been made: whatever key an address brings, nothing is asked, nothing is touched, nothing is opened.
  for(const key of [undefined,'','guess','true'])await h.fire({source:first,key});
  assert.equal(asked.length,0);assert.equal(touched,0);assert.equal(h.opened.length,0);assert.deepEqual(h.made,[]);
  // It is said, once: a page that keeps asking gets no more than that.
  assert.equal(keyless()-start,1);
  const key=h.plugin.newOpenKey();assert.match(key,/^[A-Za-z0-9_-]{24}$/);assert.equal(h.store.get('annotator-open-with').key,key);
  for(const wrong of [key+'x',key.slice(1),'',undefined])await h.fire({source:first,key:wrong});
  assert.equal(asked.length,0);assert.equal(touched,0);assert.equal(keyless()-start,1);
  // With the key the reader is asked, before the file is touched at all. "Not now" leaves everything as it was.
  await h.fire({source:first,key});assert.deepEqual(asked,[first]);assert.equal(touched,0);assert.equal(h.opened.length,0);assert.deepEqual(h.made,[]);
  // "Copy this file": a note named after the file is made where new notes go, and opening it copies the file in.
  answer='file';await h.fire({source:first,key});assert.equal(asked.length,2);
  assert.deepEqual(h.made,['Paper 1 50%.md']);assert.equal(h.metadata.get('Paper 1 50%.md').frontmatter['annotation-target'],first);
  const copy=h.opened.at(-1).file;assert.ok(copy.path.startsWith('Annotator sources/'));assert.deepEqual(Buffer.from(h.binaries.get(copy.path)).toString(),'%PDF-1.7 first');assert.equal(h.plugin.noteMatchesSource(h.files.get('Paper 1 50%.md'),copy.path),true);
  assert.ok(Notice.messages.some(message=>/Copied “Paper 1 50%” into the vault/.test(String(message))));
  // The same file again: its copy is shown through the same note. No question, no second note, no second copy.
  const copies=()=>[...h.files.keys()].filter(file=>file.startsWith('Annotator sources/')&&/\.(pdf|epub)$/.test(file)).length;
  await h.fire({source:first,key});await h.fire({source:'file://'+first.split('/').map(encodeURIComponent).join('/'),key});assert.equal(asked.length,2);assert.deepEqual(h.made,['Paper 1 50%.md']);assert.equal(copies(),1);assert.equal(h.opened.at(-1).file,copy);
  // Another file of the folder is a new question. "Always from this folder" is kept on this device, and a note's name
  // already taken by another note is not taken again.
  answer='folder';await h.fire({source:second,key});assert.equal(asked.length,3);assert.deepEqual(h.made,['Paper 1 50%.md','Second 1.md']);assert.equal(h.contents.get('Second.md'),'A note of the same name about something else');
  assert.deepEqual(h.store.get('annotator-open-with').folders,[folder]);assert.equal(copies(),2);
  // From then on a file of that folder is copied in without a question; one from another folder is still asked about.
  answer='no';await fs.writeFile(third,Buffer.from([0x50,0x4b,3,4]));const epubs=h.opened.length;await h.fire({source:third,key});assert.equal(asked.length,3);
  // That one was no book (four bytes of one): nothing of it is kept, and the note made for it a moment before is not left behind.
  assert.ok(h.made.includes('Third.md'));assert.deepEqual(h.trashed,['Third.md']);assert.equal(h.files.has('Third.md'),false);assert.equal(h.opened.length,epubs);
  await h.fire({source:far,key});assert.equal(asked.length,4);assert.equal(asked.at(-1),far);assert.equal(h.made.some(made=>/Far/.test(made)),false);
  // A file that is not what its name says is read (it was allowed), found out, and not kept.
  const kept=copies();await h.fire({source:text,key});assert.equal(copies(),kept);assert.deepEqual(h.trashed,['Third.md','Not a paper.md']);assert.equal(h.files.has('Paper 1 50%.md'),true);assert.equal(h.files.has('Second 1.md'),true);
  // Where new notes go is the vault's own setting.
  h.newNotes.path='Inbox';answer='file';await h.fire({source:far,key});assert.ok(h.made.includes('Inbox/Far.md'));answer='no';
  // Refused whatever the key: another type, a path that is not full, a network path. Nothing is asked.
  const questions=asked.length;for(const source of [path.join(folder,'Notes.md'),'Papers/Paper.pdf','//server/share/Paper.pdf','file://server/Paper.pdf'])await h.fire({source,key});assert.equal(asked.length,questions);
  // On a phone nothing outside the vault is read, key or no key.
  Platform.isMobile=true;const calls=touched;await h.fire({source:far,key});assert.equal(touched,calls);assert.equal(asked.length,questions);Platform.isMobile=false;
  // The key and the allowed folders are this device's own: they are not in the settings that sync, and neither is a yes.
  await h.plugin.persist();const saved=JSON.stringify(h.plugin.data);assert.equal(saved.includes(key),false);assert.equal(/openFolders|"folders"/.test(saved),false);assert.deepEqual(h.plugin.data.approvedSources||[],[]);
  // A new key ends the old one; with no key at all nothing outside is followed again.
  const next=h.plugin.newOpenKey(),unseen=path.join(other,'Not asked about before.pdf');assert.notEqual(next,key);const quiet=asked.length;await h.fire({source:unseen,key});assert.equal(asked.length,quiet);await h.fire({source:unseen,key:next});assert.equal(asked.length,quiet+1);
  h.plugin.dropOpenKey();assert.deepEqual(h.store.get('annotator-open-with'),{key:null,folders:[]});await h.fire({source:unseen,key:next});assert.equal(asked.length,quiet+1);
  // Through all of it nothing outside the vault was written, changed or removed.
  await fs.rm(third);await fs.rm(text);await fs.writeFile(text,'just words, whatever the name says');assert.equal((await fs.readFile(first)).toString(),'%PDF-1.7 first');assert.deepEqual((await fs.readdir(folder)).sort(),['Not a paper.pdf','Paper #1 50%.pdf','Second.pdf']);assert.deepEqual(await fs.readdir(other),['Far.pdf']);
  assert.equal(JSON.parse(untouched)[3],(await fs.stat(first)).mtimeMs);
 }finally{Platform.isMobile=false;delete globalThis.__annotatorTestPdfJs;delete globalThis.__annotatorTestRequest;h.dispose();await fs.rm(directory,{recursive:true,force:true});}
});
test('a file Obsidian opened from outside the vault is copied in by one press, or by the command, and shown where it was',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),directory=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'annotator-outside-press-'))),h=openHost();
 try{h.plugin.manifest={id:'obsidian-annotator'};h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  const real=path.join(directory,'Opened from Finder.pdf');await fs.writeFile(real,'%PDF-1.7 outside');h.app.vault.adapter.getBasePath=()=>'/unrelated/vault';
  globalThis.__annotatorTestPdfJs=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:1,fingerprints:['x'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Words'}]})})}),destroy:async()=>{}})});
  const outside=new TFile('file:'+real);outside.getRealPath=()=>real;const inside=h.add('Papers/Inside.pdf');
  const shownIn=[],leaf=file=>{const item=new WorkspaceLeaf();item.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(item.contentEl);item.app=h.app;item.view=new FileView(item);item.view.leaf=item;item.view.file=file;item.view.getViewType=()=>'pdf';item.view.viewer={child:{pdfViewer:{pdfViewer:null}}};item.openFile=async opened=>{shownIn.push([item,opened]);item.view.file=opened;};return item;};
  const there=leaf(outside),here=leaf(inside),leaves=[there,here];h.app.workspace.getLeavesOfType=type=>type==='pdf'?leaves:type==='annotator-sidebar'?[{}]:[];let recent=there;h.app.workspace.getMostRecentLeaf=()=>recent;
  // No key is needed and no question is asked here: the reader opened the file, and presses the button.
  let asked=0;h.plugin.openApproval=async()=>{asked++;return 'no';};h.plugin.sourceApproval=async()=>{asked++;return 'no';};
  const before=Notice.messages.length;await h.plugin.onload();h.events.get('metadata:resolved')();h.plugin.bindSources();
  const said=Notice.messages.slice(before).filter(message=>/outside your vault/.test(message.textContent??String(message)));assert.equal(said.length,1);
  said[0].querySelector('button').click();for(let turn=0;turn<200&&!shownIn.length;turn++)await later(5);
  // A note for it was made in the vault, the file was copied in, and the copy is shown in the tab the file was in.
  assert.deepEqual(h.made,['Opened from Finder.md']);assert.equal(h.metadata.get('Opened from Finder.md').frontmatter['annotation-target'],real);
  assert.equal(shownIn.length,1);assert.equal(shownIn[0][0],there);assert.ok(shownIn[0][1].path.startsWith('Annotator sources/'));assert.deepEqual(Buffer.from(h.binaries.get(shownIn[0][1].path)).toString(),'%PDF-1.7 outside');
  assert.equal(asked,0);assert.equal((await fs.readFile(real)).toString(),'%PDF-1.7 outside');assert.deepEqual(await fs.readdir(directory),['Opened from Finder.pdf']);
  // The command does the same for the file in front, and is there only for a PDF or book that is outside the vault.
  const command=h.plugin.commands.find(each=>each.id==='copy-outside-file');there.view.file=outside;assert.equal(command.checkCallback(true),true);
  recent=here;assert.equal(command.checkCallback(true),false);recent=there;Platform.isMobile=true;assert.equal(command.checkCallback(true),false);Platform.isMobile=false;
  const text=new TFile('file:'+path.join(directory,'Words.md'));text.getRealPath=()=>path.join(directory,'Words.md');there.view.file=text;assert.equal(command.checkCallback(true),false);
  // Run again for the same file, it shows the copy there already is: no second note, no second copy.
  there.view.file=outside;command.checkCallback(false);for(let turn=0;turn<200&&shownIn.length<2;turn++)await later(5);
  assert.equal(shownIn.length,2);assert.equal(shownIn[1][1],shownIn[0][1]);assert.deepEqual(h.made,['Opened from Finder.md']);assert.equal([...h.files.keys()].filter(file=>file.startsWith('Annotator sources/')&&file.endsWith('.pdf')).length,1);
 }finally{Platform.isMobile=false;delete globalThis.__annotatorTestPdfJs;h.dispose();await fs.rm(directory,{recursive:true,force:true});}
});
test('after a file is shared to Obsidian on a phone, its menu offers to open a PDF or book in Annotator',async()=>{
 const {Menu}=await import('./.generated/plugin-boundary.mjs');
 const h=openHost();try{h.plugin.manifest={id:'obsidian-annotator'};await h.plugin.onload();
  const heard=h.events.get('receive-files-menu');assert.equal(typeof heard,'function');
  const pdf=h.add('Attachments/Shared.pdf'),book=h.add('Attachments/Shared.epub'),picture=h.add('Attachments/Photo.png'),note=h.add('Shared.md');
  let menu=new Menu();heard(menu,[picture,pdf,note]);assert.deepEqual(menu.items.map(item=>item.title),['Open in Annotator']);menu.items[0].run();for(let turn=0;turn<50&&!h.opened.length;turn++)await later(2);assert.equal(h.opened.at(-1).file,pdf);
  menu=new Menu();heard(menu,[pdf,book]);assert.deepEqual(menu.items.map(item=>item.title),['Open “Shared.pdf” in Annotator','Open “Shared.epub” in Annotator']);menu.items[1].run();for(let turn=0;turn<50&&h.opened.length<2;turn++)await later(2);assert.equal(h.opened.at(-1).file,book);
  // Nothing to offer, nothing added; and whatever arrives instead of a menu or a list of files, nothing breaks.
  menu=new Menu();heard(menu,[picture,note]);assert.equal(menu.items.length,0);
  const outside=new TFile('file:/Users/someone/Paper.pdf');outside.getRealPath=()=>'/Users/someone/Paper.pdf';menu=new Menu();heard(menu,[outside,{path:'x.pdf',extension:'pdf'},'x.pdf',null]);assert.equal(menu.items.length,0);
  for(const [first,second] of [[null,[pdf]],[undefined,undefined],[{},[pdf]],[new Menu(),null],[new Menu(),'x'],[{addItem(){throw new Error('changed');}},[pdf]]])assert.doesNotThrow(()=>heard(first,second));
 }finally{h.dispose();}
});
test('a yes for a file on this computer is for the one copy then made: it is not kept, and not taken from older settings',async()=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),directory=await fs.mkdtemp(path.join(os.tmpdir(),'annotator-one-yes-')),h=openHost();
 try{const external=path.join(directory,'Paper.pdf');await fs.writeFile(external,'%PDF-1.7 first');
  const note=h.add('Local.md','Unchanged',{'annotation-target':external});h.app.vault.adapter.getBasePath=()=>'/unrelated/vault';
  globalThis.__annotatorTestPdfJs=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:1,fingerprints:['x'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Words'}]})})}),destroy:async()=>{}})});
  // Settings written before: a yes for a file address is not carried over; one for an internet address is.
  h.plugin.data={approvedSources:['file:///Users/someone/Old.pdf','https://example.org/kept.pdf','origin:https://example.org']};
  const asked=[];h.plugin.sourceApproval=async address=>{asked.push(address);return 'yes';};await h.plugin.onload();
  assert.deepEqual([...h.plugin.approvedSources].sort(),['https://example.org/kept.pdf','origin:https://example.org']);
  await h.plugin.openNoteTarget(note);assert.equal(asked.length,1);const copy=h.opened.at(-1).file;await h.plugin.persistQueue;
  assert.equal((h.plugin.data.approvedSources||[]).some(item=>item.startsWith('file:')),false);assert.equal([...h.plugin.approvedSources].some(item=>item.startsWith('file:')),false);
  // While the copy is there it is what is read: no question, and the file outside is not looked at.
  await h.plugin.openNoteTarget(note);assert.equal(asked.length,1);
  // The copy is gone and the file at that path is another one now: the old yes does not cover it.
  h.files.delete(copy.path);h.binaries.delete(copy.path);await fs.writeFile(external,'%PDF-1.7 another file altogether');
  h.plugin.sourceApproval=async address=>{asked.push(address);return 'no';};await assert.rejects(h.plugin.openNoteTarget(note),/was not allowed/);assert.equal(asked.length,2);assert.equal(h.files.has(copy.path),false);
 }finally{delete globalThis.__annotatorTestPdfJs;h.dispose();await fs.rm(directory,{recursive:true,force:true});}
});
test('on a disk that ignores the case of letters, a path into the vault written in another case is the vault\'s own file',async()=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),h=openHost();
 const directory=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'Annotator-Case-')));
 try{h.app.vault.adapter.getBasePath=()=>'/Users/test/Vault';const file=h.add('Books/Paper.pdf'),note=h.add('Case.md','',{'annotation-target':'/users/TEST/vault/books/PAPER.pdf'}),exact=h.add('Exact.md','',{'annotation-target':'/Users/test/Vault/Books/Paper.pdf'});
  await h.plugin.onload();
  // A disk that tells the two apart: the other spelling is some other folder, outside the vault.
  h.plugin.foldVaultCase=false;assert.ok(h.plugin.targetKey(note).startsWith('remote:file:'));assert.equal(h.plugin.targetKey(exact),file.path);
  // A disk that does not: it is the file in the vault, opened where it is, and not copied.
  h.plugin.foldVaultCase=true;assert.equal(h.plugin.targetKey(note),file.path);assert.equal(h.plugin.targetKey(exact),file.path);
  await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file,file);assert.equal([...h.files.keys()].some(each=>each.startsWith('Annotator sources/')),false);
  // A neighbour whose name only begins like the vault's is still outside, whatever the case.
  assert.ok(h.plugin.targetKey(h.add('Near.md','',{'annotation-target':'/users/test/VAULT-copy/Books/Paper.pdf'})).startsWith('remote:file:'));
  // Two files that differ only in case (a vault from a disk that tells them apart): neither is guessed at.
  h.add('books/paper.pdf');assert.ok(h.plugin.targetKey(h.add('Either.md','',{'annotation-target':'/USERS/test/vault/BOOKS/paper.PDF'})).startsWith('remote:file:'));assert.equal(h.plugin.targetKey(exact),file.path);
  // The note opened above keeps the file it was found to mean.
  assert.equal(h.plugin.targetKey(note),file.path);
  // What the disk does is asked of the disk itself.
  const other=directory===directory.toUpperCase()?directory.toLowerCase():directory.toUpperCase();let same=false;try{const [a,b]=await Promise.all([fs.stat(directory),fs.stat(other)]);same=a.ino===b.ino&&a.dev===b.dev;}catch{same=false;}
  h.app.vault.adapter.getBasePath=()=>directory;h.plugin.foldVaultCase=!same;await h.plugin.readVaultCase();assert.equal(h.plugin.foldVaultCase,same);
  h.app.vault.adapter.getBasePath=()=>path.join(directory,'no such folder');h.plugin.foldVaultCase=true;await h.plugin.readVaultCase();assert.equal(h.plugin.foldVaultCase,false);
 }finally{h.dispose();await fs.rm(directory,{recursive:true,force:true});}
});

test('the plugin starts when another plugin already opens .fb2 files, and opens a FictionBook (FB2 or FB3) in the book reader by name',async()=>{
 const h=host();try{
  const registered=[];h.plugin.registerExtensions=(extensions,view)=>{if(extensions.includes('fb2'))throw new Error('Attempting to register an existing file extension "fb2".');registered.push(...extensions.map(extension=>`${extension}:${view}`));};
  await h.plugin.onload();assert.deepEqual(registered,['epub:annotator-native-epub','fbz:annotator-native-epub','fb3:annotator-native-epub','mobi:annotator-native-epub','prc:annotator-native-epub','azw3:annotator-native-epub']);
  // A zipped book ends in .zip, which is no reader's to claim; it and a .fb2 another plugin has taken open in the book view by name.
  const states=[];h.app.workspace.getLeaf=()=>({openFile:async file=>h.opened.push({file}),setViewState:async state=>{states.push(state);}});
  for(const name of ['Books/Dama.fb2.zip','Books/Dama.fb2','Books/Dama.fbz','Books/Dama.fb3']){h.add(name);const note=h.add(name+'.md','',{'annotation-target':name});await h.plugin.openNoteTarget(note);}
  assert.deepEqual(states.map(state=>[state.type,state.state.file]),[['annotator-native-epub','Books/Dama.fb2.zip'],['annotator-native-epub','Books/Dama.fb2'],['annotator-native-epub','Books/Dama.fbz'],['annotator-native-epub','Books/Dama.fb3']]);assert.equal(h.opened.length,0);
  // A zipped book is not in Obsidian's file list unless every file type is shown; a command lists the vault's FictionBooks and opens the one chosen.
  h.app.vault.getFiles=()=>[...h.files.values()];let sidebar=0;h.plugin.openSidebar=async()=>{sidebar++;};
  const command=h.plugin.commands.find(item=>item.id==='open-fictionbook');assert.equal(command.name,'Open a FictionBook (FB2 or FB3) from this vault…');
  let chooser;const {Modal}=await import('./.generated/plugin-boundary.mjs'),open=Modal.prototype.open;Modal.prototype.open=function(){chooser=this;};try{command.callback();}finally{Modal.prototype.open=open;}
  assert.deepEqual(chooser.getItems().map(file=>file.path),['Books/Dama.fb2.zip','Books/Dama.fb2','Books/Dama.fbz','Books/Dama.fb3']);assert.equal(chooser.getItemText(chooser.getItems()[0]),'Books/Dama.fb2.zip');
  chooser.onChooseItem(chooser.getItems()[0]);await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual([states.at(-1).type,states.at(-1).state.file],['annotator-native-epub','Books/Dama.fb2.zip']);assert.equal(states.length,5);assert.equal(sidebar,1);
  // An EPUB and any other archive open as they always have.
  h.add('Books/Other.epub');await h.plugin.openNoteTarget(h.add('Other.md','',{'annotation-target':'Books/Other.epub'}));assert.equal(h.opened.length,1);assert.equal(h.opened[0].file.path,'Books/Other.epub');assert.equal(states.length,5);
  // The list of annotated sources says which kind of FictionBook each is, and calls it by the book's own name.
  const {scanLibrary,displayTitle}=await import('./.generated/plugin-boundary.mjs');const kinds=new Map((await scanLibrary(h.plugin)).map(entry=>[entry.target,entry.kind]));
  assert.deepEqual(['Books/Dama.fb2.zip','Books/Dama.fbz','Books/Dama.fb3','Books/Other.epub'].map(target=>kinds.get(target)),['fb2','fb2','fb3','epub']);
  assert.equal(displayTitle('Dama.fb3.annotations'),'Dama');assert.equal(displayTitle('Dama.fb2.annotations'),'Dama');
 }finally{h.dispose();}
});
test('Kindle books open in the book reader, by name where another plugin has their extension, and a Calibre link to a book that is only a Kindle book is followed and copied in',async()=>{
 const fs=nodeRequire('fs'),os=nodeRequire('os'),path=nodeRequire('path'),root=fs.mkdtempSync(path.join(os.tmpdir(),'annotator-kindle-'));
 const {kf8}=await import('./support/mobi-writer.mjs'),book=new Uint8Array(kf8({files:['<html><head><title>T</title></head><body>\u0001<p>Kindle words.</p></body></html>']}));
 const put=(file,bytes)=>{const full=path.join(root,file);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,bytes);return full;};
 const azw3=put('Books/Jane Doe/Kindle only (3)/Kindle only - Jane Doe.azw3',book);put('Books/Jane Doe/Kindle only (3)/cover.jpg','x');put('Books/Jane Doe/Both (4)/Both - Jane Doe.azw3',book);put('Books/Jane Doe/Both (4)/Both - Jane Doe.epub','PK');
 globalThis.__annotatorTestRequest=async()=>{throw new Error('Local files must not use HTTP');};
 const h=host();try{h.plugin.manifest={id:'obsidian-annotator'};h.app.vault.adapter.getBasePath=()=>'/unrelated/vault';
  const registered=[];h.plugin.registerExtensions=(extensions,view)=>{if(extensions.includes('mobi'))throw new Error('Attempting to register an existing file extension "mobi".');registered.push(...extensions.map(extension=>`${extension}:${view}`));};
  await h.plugin.onload();assert.deepEqual(registered,['epub:annotator-native-epub','fb2:annotator-native-epub','fbz:annotator-native-epub','fb3:annotator-native-epub','prc:annotator-native-epub','azw3:annotator-native-epub']);
  const states=[];h.app.workspace.getLeaf=()=>({openFile:async file=>h.opened.push({file}),setViewState:async state=>{states.push(state);}});
  for(const name of ['Books/Book.mobi','Books/Book.prc','Books/Book.azw3']){h.add(name);await h.plugin.openNoteTarget(h.add(name+'.md','',{'annotation-target':name}));}
  assert.deepEqual(states.map(state=>[state.type,state.state.file]),[['annotator-native-epub','Books/Book.mobi'],['annotator-native-epub','Books/Book.prc'],['annotator-native-epub','Books/Book.azw3']]);assert.equal(h.opened.length,0);
  // A Calibre book with an EPUB is still its EPUB; one with only a Kindle book is that book, asked about, copied in and opened in the reader.
  h.plugin.display={...h.plugin.display,calibreLibraries:path.join(root,'Books')};
  await h.plugin.followAppLink('calibre://view-book/Books/4/AZW3');assert.match(h.plugin.appLinkPaths['calibre://view-book/Books/4/AZW3'],/Both - Jane Doe\.epub$/);
  const note=h.add('K.md','Unchanged',{'annotation-target':'calibre://show-book/Books/3'});
  await h.plugin.openNoteTarget(note);assert.equal(h.plugin.appLinkPaths['calibre://show-book/Books/3'],azw3);
  const copy=states.at(-1).state.file;assert.equal(states.at(-1).type,'annotator-native-epub');assert.match(copy,/^Annotator sources\/[0-9a-f]{64}\.azw3$/);
  assert.deepEqual([...new Uint8Array(h.binaries.get(copy))],[...book]);assert.equal(h.plugin.targetKey(note),copy);assert.equal(h.contents.get(note.path),'Unchanged');
  // A file that is not a Kindle book, or one with DRM, is not copied in.
  const {mobi6}=await import('./support/mobi-writer.mjs');put('Books/Jane Doe/Locked (5)/Locked.mobi',new Uint8Array(mobi6({html:'<p>x</p>',encryption:2})));
  await assert.rejects(h.plugin.openNoteTarget(h.add('L.md','',{'annotation-target':'calibre://show-book/Books/5'})),/protected by DRM/);assert.equal([...h.binaries.keys()].filter(key=>key.startsWith('Annotator sources/')).length,1);
  // A Kindle book on the web is not fetched: it is not a source the reader downloads.
  assert.equal(h.plugin.targetKey(h.add('W.md','',{'annotation-target':'https://example.org/book.mobi'})),'web:https://example.org/book.mobi');
 }finally{h.dispose();fs.rmSync(root,{recursive:true,force:true});}
});
test('the plugin starts whichever book extension another plugin already owns, its PDF, web and video parts still work, and an EPUB another plugin opens is opened in the book reader by name',async()=>{
 const books=['epub','fb2','fbz','fb3','mobi','prc','azw3'];
 for(const taken of books){
  const h=host();try{
   const registered=[],views=[],menus=[],states=[],on=h.app.workspace.on;
   h.plugin.registerExtensions=(extensions,view)=>{if(extensions.includes(taken))throw new Error(`Attempting to register an existing file extension "${taken}".`);registered.push(...extensions.map(extension=>`${extension}:${view}`));};
   h.plugin.registerView=type=>{views.push(type);};h.app.workspace.on=(name,fn)=>{if(name==='file-menu')menus.push(fn);return on(name,fn);};
   await h.plugin.onload();
   assert.deepEqual(registered,books.filter(extension=>extension!==taken).map(extension=>`${extension}:annotator-native-epub`),taken);
   for(const type of ['annotator-native-epub','annotator-native-video','annotator-sidebar'])assert.ok(views.includes(type),`${taken}: ${type}`);
   // A leaf shows what it is asked to; the core Web viewer's page is a <webview>.
   h.app.workspace.getLeaf=()=>{const leaf={openFile:async file=>h.opened.push({file}),setViewState:async state=>{states.push(state);const containerEl=h.dom.window.document.createElement('div');if(state.type==='webviewer')containerEl.append(Object.assign(h.dom.window.document.createElement('webview'),{executeJavaScript:async()=>null,getURL:()=>state.state.url}));leaf.view={containerEl,getViewType:()=>state.type};}};return leaf;};
   // PDF, web page and video notes open as they always have.
   h.add('Papers/Paper.pdf');await h.plugin.openNoteTarget(h.add('Paper.md','',{'annotation-target':'Papers/Paper.pdf'}));
   assert.deepEqual(h.opened.map(item=>item.file.path),['Papers/Paper.pdf'],taken);
   await h.plugin.openNoteTarget(h.add('Page.md','',{'annotation-target':'https://example.org/article'}));
   assert.deepEqual([states.at(-1).type,states.at(-1).state.url],['webviewer','https://example.org/article'],taken);
   await h.plugin.openNoteTarget(h.add('Clip.md','',{'annotation-target-type':'video','annotation-target':'https://www.youtube.com/watch?v=M7lc1UVf-VE'}));
   assert.deepEqual([states.at(-1).type,states.at(-1).state.file],['annotator-native-video','Clip.md'],taken);
   // An EPUB opens in the book reader from its annotation note and from its menu (Annotate): by name where another plugin has .epub.
   const book=h.add('Books/Book.epub'),before=states.length;h.opened.length=0;
   await h.plugin.openNoteTarget(h.add('Book.md','',{'annotation-target':'Books/Book.epub'}));
   let sidebar=0;h.plugin.openSidebar=async()=>{sidebar++;};const items=[];
   for(const fn of menus)fn({addItem(make){const item={setTitle(title){item.title=title;return item;},setIcon(){return item;},onClick(click){item.click=click;return item;}};make(item);items.push(item);}},book);
   const annotate=items.find(item=>item.title==='Annotate');assert.ok(annotate,taken);annotate.click();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(sidebar,1,taken);
   if(taken==='epub'){
    assert.deepEqual(states.slice(before).map(state=>[state.type,state.state.file]),[['annotator-native-epub','Books/Book.epub'],['annotator-native-epub','Books/Book.epub']]);assert.equal(h.opened.length,0);
   }else{
    assert.equal(states.length,before,taken);assert.deepEqual(h.opened.map(item=>item.file.path),['Books/Book.epub','Books/Book.epub'],taken);
   }
  }finally{h.dispose();}
 }
});
// The host's own Markdown editor, as far as the composer on the page uses it: a field that says when it changes.
function hostEditor(h){
 const w=h.dom.window,made=[];
 class Base{constructor(app,container){this.value='';this.editorEl=w.document.createElement('div');this.editorEl.className='cm-content';container.append(this.editorEl);this.sourceMode=false;const self=this;this.editor={focus(){},lastLine:()=>0,getLine:()=>self.value,setCursor(){},getSelection:()=>'',getCursor:()=>({line:0,ch:0}),replaceSelection(){}};this.cm={contentDOM:this.editorEl};made.push(this);}
  buildLocalExtensions(){return [];} onUpdate(){} set(value){this.value=value;} get(){return this.value;} destroy(){}
  type(value){this.value=value;this.onUpdate({docChanged:true,state:{doc:{toString:()=>value}}},true);}}
 class Shown extends Base{}
 h.app.embedRegistry={embedByExtension:{md:()=>({editable:false,showEditor(){this.editMode=new Shown(h.app,w.document.createElement('div'));made.pop();},unload(){}})}};
 h.app.keymap={pushScope(){},popScope(){}};h.app.scope={};
 return made;
}
test('a text box from start to page: the command places it, its words are typed beside it and shown on the page as they are typed, and saving writes an area that shows its note; nothing is written for one given up',async()=>{
 const {Notice,Platform}=await import('./.generated/plugin-boundary.mjs');
 const h=host();try{
  const {leaf}=matchPdf(h,[['Neural machine translation is studied here.']]);const editors=hostEditor(h),w=h.dom.window,proto=w.HTMLElement.prototype,measure=proto.getBoundingClientRect;
  proto.getBoundingClientRect=function(){return this.closest?.('.page')?{left:0,top:0,width:100,height:100,right:100,bottom:100}:measure.call(this);};
  const painted=()=>new Promise(resolve=>setTimeout(resolve,60)).then(settleMatches);
  await h.plugin.onload();h.plugin.bindSources();await settleMatches();const binding=h.plugin.bindings.get(leaf.view),pdf=binding.host,key='Papers/Paper.pdf';await pdf.loading;
  leaf.contentEl.innerHTML='<div class="page" data-page-number="1"><div class="textLayer"><span>Neural machine translation is studied here.</span></div></div>';await settleMatches();
  const page=leaf.contentEl.querySelector('.page'),pointer=(type,target,x,y)=>target.dispatchEvent(new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y}));
  const composer=()=>w.document.querySelector('.annotator-floating-composer'),draft=()=>leaf.contentEl.querySelector('.annotator-text-draft .annotator-text-box');
  // The command, for a hotkey: offered where a PDF is open, and it starts placing a box at the size used last.
  const command=h.plugin.commands.find(each=>each.id==='add-text-box');assert.equal(command.name,'Add text box (PDF)');assert.equal(command.checkCallback(true),true);
  h.plugin.lastTextSize='large';command.checkCallback(false);assert.equal(pdf.placingText,true);assert.equal(leaf.contentEl.querySelector('.annotator-text-hint [aria-pressed="true"]').dataset.size,'large');
  pointer('pointerdown',page,20,30);pointer('pointerup',w.document,20,30);
  // Placed: nothing is written yet; the words are typed beside the box, which shows them as they come.
  assert.equal(pdf.placingText,false);assert.equal([...h.files.keys()].some(path=>path.endsWith('.md')),false,'no note made for a box with no words');
  assert.deepEqual(h.plugin.draft.box,{area:{page:1,x:2000,y:3000,w:3000,h:4800},size:'large'});assert.equal(h.plugin.editMode,true);
  assert.ok(composer());assert.equal(composer().classList.contains('is-sheet'),false);assert.equal(composer().querySelector('.annotator-editor-kind').textContent,'Text box · page 1');assert.equal(composer().querySelector('.annotator-floating-quote'),null);
  assert.ok(draft());assert.equal(draft().textContent,'');
  editors.at(-1).type('Hello **page**\nand a second line');assert.equal(h.plugin.comment,'Hello **page**\nand a second line');assert.equal(draft().textContent,'Hello page\nand a second line');
  composer().querySelector('.annotator-editor-inks [data-annotator-ink="blue"]').click();assert.equal(draft().dataset.annotatorInk,'blue');
  // Saved: an area of the page with its words as its note and the one member that shows them.
  composer().querySelector('.annotator-native-actions button.mod-cta').click();await settleMatches();
  const stored=h.plugin.notes.get(key).records.find(row=>row.pageText);assert.ok(stored);
  assert.deepEqual({text:stored.text,pageText:stored.pageText,color:stored.color,page:stored.nativePdf.page,selector:stored.target[0].selector},{text:'Hello **page**\nand a second line',pageText:'large',color:'blue',page:1,selector:[{type:'FragmentSelector',conformsTo:'http://www.w3.org/TR/media-frags/',value:'page=1&xywh=percent:20,30,30,48'}]});
  assert.equal(h.plugin.draft,null);assert.equal(composer(),null);assert.equal(draft(),null);await painted();
  const saved=()=>leaf.contentEl.querySelector('.annotator-native-areas .annotator-text-box');assert.equal(saved().textContent,'Hello page\nand a second line');
  // Typed in again (Enter on the box): its note opens beside it, and the page shows the words being changed; saving is an ordinary edit of the note.
  saved().dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));assert.equal(h.plugin.editing.annotation.id,stored.id);assert.equal(composer().querySelector('.annotator-editor-kind').textContent,'Text box · page 1');
  editors.at(-1).type('Changed words');assert.equal(saved().textContent,'Changed words');
  composer().querySelector('.annotator-native-actions button.mod-cta').click();await settleMatches();await painted();
  const changed=h.plugin.notes.get(key).records.find(row=>row.id===stored.id);assert.equal(changed.text,'Changed words');assert.equal(changed.pageText,'large');assert.deepEqual(changed.target,stored.target);
  // Given up: no words, nothing saved, and Cancel takes the box away and keeps no draft.
  const note=h.plugin.notes.get(key).note,before=h.contents.get(note.path),since=Notice.messages.length;
  h.plugin.addTextBoxOn(key);pointer('pointerdown',page,50,50);pointer('pointerup',w.document,50,50);assert.ok(draft());
  composer().querySelector('.annotator-native-actions button.mod-cta').click();await settleMatches();assert.equal(h.contents.get(note.path),before);assert.ok(Notice.messages.slice(since).some(each=>/Type the words of the text box first/.test(String(each))));
  [...composer().querySelectorAll('.annotator-native-actions button')].find(button=>button.textContent==='Cancel').click();assert.equal(draft(),null);assert.equal(h.plugin.draft,null);assert.equal(h.plugin.recoverableDrafts.length,0);assert.equal(h.contents.get(note.path),before);
  // A phone: no header button, the command starts it, a tap places it and the words are typed in the sheet along the bottom.
  Platform.isMobile=true;Platform.isPhone=true;w.document.body.classList.add('is-mobile','is-phone');let collapsed=0;h.app.workspace.rightSplit.collapse=()=>collapsed++;
  command.checkCallback(false);assert.match(leaf.contentEl.querySelector('.annotator-text-hint span').textContent,/^Tap where the words go/);pointer('pointerdown',page,10,10);pointer('pointerup',w.document,10,10);
  assert.ok(composer().classList.contains('is-sheet'));assert.equal(collapsed,1,'the drawer steps aside for the sheet');assert.equal(composer().querySelector('.annotator-editor-kind').textContent,'Text box · page 1');assert.ok(draft());
  editors.at(-1).type('Typed on a phone');assert.equal(draft().textContent,'Typed on a phone');composer().querySelector('.annotator-native-actions button.mod-cta').click();await settleMatches();
  assert.ok(h.plugin.notes.get(key).records.some(row=>row.text==='Typed on a phone'&&row.pageText==='large'));
  proto.getBoundingClientRect=measure;
 }finally{Platform.isMobile=false;Platform.isPhone=false;h.dispose();}
});
test('a note page after a PDF page: the command begins a note about the page being read, kept as the page note it is, so the original Annotator lists it as one; its marker at the foot of that page opens it',async()=>{
 const legacy=await import('./.generated/legacy.mjs');
 const h=host();try{
  const {leaf}=matchPdf(h,[['First page words.'],['Second page words.'],['Third page words.']]);const viewer=leaf.view.viewer.child.pdfViewer.pdfViewer;
  await h.plugin.onload();h.plugin.bindSources();await settleMatches();const binding=h.plugin.bindings.get(leaf.view),pdf=binding.host,key='Papers/Paper.pdf';await pdf.loading;
  leaf.contentEl.innerHTML=['First','Second','Third'].map((word,i)=>`<div class="page" data-page-number="${i+1}"><div class="textLayer"><span>${word} page words.</span></div></div>`).join('');await settleMatches();
  // Offered where a PDF is open, at a page.
  const command=h.plugin.commands.find(each=>each.id==='add-note-page');assert.equal(command.name,'Add a note page after this page (PDF)');assert.equal(command.checkCallback(true),true);
  viewer.currentPageNumber=0;assert.equal(command.checkCallback(true),false,'no page being read, nothing to put a page after');
  viewer.currentPageNumber=2;command.checkCallback(false);await settleMatches();
  assert.equal(h.plugin.editMode,true);assert.equal(h.plugin.draft.page,2);assert.equal(h.plugin.draft.parent,undefined);assert.equal(h.plugin.selection,null);
  h.plugin.updateComment('## My own page\n\n- a list\n- of thoughts');await h.plugin.save();await settleMatches();
  const stored=h.plugin.notes.get(key).records.find(row=>row.text.startsWith('## My own page'));assert.ok(stored);
  assert.deepEqual(stored.nativePdf,{version:1,page:2});assert.deepEqual(stored.target,[{source:stored.uri}]);assert.equal(stored.references,undefined);
  // The same as a page note begun on that page by "New page note": nothing new is stored.
  const plain=h.plugin.commands.find(each=>each.id==='new-page-note');plain.callback();await settleMatches();h.plugin.updateComment('Plain page note');await h.plugin.save();await settleMatches();
  const other=h.plugin.notes.get(key).records.find(row=>row.text==='Plain page note'),shape=row=>({keys:Object.keys(row).sort(),target:row.target,nativePdf:row.nativePdf,document:row.document,uri:row.uri});
  assert.deepEqual(shape(stored),shape(other));
  // The original Annotator reads it from the note as a page note: no selector, the same words.
  const notePath=[...h.contents.keys()].find(path=>path.endsWith('.md')),old=legacy.loadAnnotationsAtUriFromFileText(new URL(`https://local.invalid/search?uri=${stored.uri}`),h.contents.get(notePath));
  const read=old.rows.find(row=>row.id===stored.id);assert.ok(read);assert.equal(read.text,stored.text);assert.deepEqual(read.target,[{source:stored.uri}]);
  // On the page: a marker at the foot of page 2, which opens the note in the sidebar, rendered and editable there.
  await new Promise(resolve=>setTimeout(resolve,60));await settleMatches();
  const marker=leaf.contentEl.querySelector(`.page[data-page-number="2"] > .annotator-page-notes .annotator-page-note-mark[data-annotation-id="${stored.id}"]`);assert.ok(marker);
  assert.equal(marker.getAttribute('aria-label'),'My own page a list of thoughts');assert.equal(leaf.contentEl.querySelector('.page[data-page-number="1"] .annotator-page-notes'),null);
  marker.click();assert.equal(h.plugin.editing.annotation.id,stored.id);assert.equal(h.plugin.editMode,false);
  // The sidebar goes to its card on the Page Notes tab each time the marker is pressed, also when the note is the one already selected and the Annotations tab was chosen since.
  {const w=h.dom.window,content=w.document.createElement('div');w.document.body.append(content);const view=new AnnotationView({contentEl:content,app:h.app},h.plugin);h.plugin.currentFile=key;
   const scrolled=[];w.HTMLElement.prototype.scrollIntoView=function(){scrolled.push(this.dataset.annotationId);};
   const tab=()=>content.querySelector('[role=tab][aria-selected="true"]').textContent,card=()=>content.querySelector(`.annotator-card-list [data-annotation-id="${stored.id}"]`);
   view.show();assert.match(tab(),/^Page Notes/);assert.ok(card().classList.contains('is-selected'));
   content.querySelectorAll('[role=tab]')[0].click();assert.match(tab(),/^Annotations/);assert.equal(card(),null);
   scrolled.length=0;marker.click();view.show();
   assert.match(tab(),/^Page Notes/,'back on the tab its card is on');assert.ok(card().classList.contains('is-selected'));assert.deepEqual(scrolled,[stored.id],'and scrolled to it');
   view.show();assert.deepEqual(scrolled,[stored.id],'drawn again without being opened again: left where it is');
   content.querySelectorAll('[role=tab]')[0].click();view.show();assert.match(tab(),/^Annotations/,'a tab chosen after is kept');}
  // Without a PDF the command is not offered.
  h.app.workspace.getLeavesOfType=()=>[];h.plugin.currentFile=null;assert.equal(command.checkCallback(true),false);
 }finally{h.dispose();}
});
test('a highlight over PDF line ends is written in the note as the page reads, words apart, while its stored passage is the PDF\'s text',async()=>{
 const h=host();try{
  const {leaf}=matchPdf(h,[[{str:'Evolution favours a',hasEOL:true},{str:'large number of high-evolvability',hasEOL:true},{str:'genomes, instead',hasEOL:true},{str:'relying on drift.'}]]);
  await h.plugin.onload();h.plugin.bindSources();await settleMatches();const binding=h.plugin.bindings.get(leaf.view),pdf=binding.host,key='Papers/Paper.pdf';await pdf.loading;
  const text='Evolution favours alarge number of high-evolvabilitygenomes, insteadrelying on drift.',exact='alarge number of high-evolvabilitygenomes, insteadrelying',start=text.indexOf(exact);
  await h.plugin.beginCapture({file:key,exact,prefix:text.slice(0,start),suffix:text.slice(start+exact.length),page:1,start,end:start+exact.length,revision:`${key}:1:0:${pdf.generation}`,nativeOwner:binding.owner},'highlight');await settleMatches();
  const note=h.plugin.notes.get(key).note,written=h.contents.get(note.path),row=storeRead(written)[0];
  assert.match(written,/==a large number of high-evolvability genomes, instead relying== /,'the visible line reads as the page');
  assert.equal(quoteOfRow(row),exact,'the stored passage is the PDF\'s text, which finds it again');
  assert.equal(h.plugin.notes.get(key).quotes,undefined,'and the line is not taken for the reader\'s own quote');
 }finally{h.dispose();}
});
test('any area can show its note on the page and stop again; a text box\'s size is chosen from its menu, and only one member of its note changes',async()=>{
 const h=host();try{
  const {leaf}=matchPdf(h,[['Neural machine translation is studied here.']]);
  await h.plugin.onload();h.plugin.bindSources();await settleMatches();const key='Papers/Paper.pdf',pdf=h.plugin.bindings.get(leaf.view).host;await pdf.loading;
  await h.plugin.saveArea(key,pdf,{page:1,x:1000,y:1000,w:3000,h:2000},null,'');await settleMatches();
  const note=h.plugin.notes.get(key).note,row=()=>h.plugin.notes.get(key).records[0],titles=menu=>menu.items.map(item=>[item.title,item.checked]),item=(menu,title)=>menu.items.find(each=>each.title===title);
  h.plugin.updateComment('A figure that matters');await h.plugin.save();await settleMatches();
  // An area offers to show its note on the page; it is not shown yet, and no sizes are offered.
  let menu=h.plugin.annotationMenu(key,row());assert.deepEqual(titles(menu).filter(([title])=>/text$|on the page/.test(title)),[['Show note on the page',false]]);
  const before=h.contents.get(note.path);item(menu,'Show note on the page').run();await settleMatches();
  assert.equal(row().pageText,'medium','at the size used last');assert.equal(h.contents.get(note.path),before.replace(/("page":1})}/,'$1,"pageText":"medium"}'),'one member added; everything else as it was');
  // A text box: its three sizes, its own checked; another size rewrites the member in place.
  menu=h.plugin.annotationMenu(key,row());assert.deepEqual(titles(menu).filter(([title])=>/text$|on the page/.test(title)),[['Show note on the page',true],['Small text',false],['Medium text',true],['Large text',false]]);
  item(menu,'Small text').run();await settleMatches();assert.equal(row().pageText,'small');assert.equal(h.plugin.lastTextSize,'small','the size is remembered for the next box');
  item(h.plugin.annotationMenu(key,row()),'Show note on the page').run();await settleMatches();assert.equal(row().pageText,undefined);assert.equal(h.contents.get(note.path),before,'the area is exactly what it was');
  // A passage or a drawing has no such items.
  const passage={...row(),id:'p',target:[{source:row().target[0].source,selector:[{type:'TextQuoteSelector',exact:'machine'}]}]};
  assert.equal(h.plugin.annotationMenu(key,passage).items.some(each=>each.title==='Show note on the page'),false);
 }finally{h.dispose();}
});
test('an archive.org item link as a target is looked up once after one question naming archive.org, its book downloaded and remembered; a lent book is refused with the reason',async()=>{
 // archive.org's answers as its metadata API gave them on 2026-11-16, trimmed to the fields read.
 const items={
  AlicesAdventuresInWonderland:{metadata:{identifier:'AlicesAdventuresInWonderland'},files:[{name:'alice-in-wonderland.pdf',format:'Text PDF',size:'2270965',source:'original'},{name:'alice-in-wonderland.epub',format:'EPUB',size:'2385293',source:'derivative'}]},
  alicesadventure00carr:{metadata:{identifier:'alicesadventure00carr','access-restricted-item':'true'},files:[{name:'alicesadventure00carr.pdf',format:'Text PDF',source:'derivative',private:'true'},{name:'alicesadventure00carr_encrypted.pdf',format:'ACS Encrypted PDF',source:'derivative'}]}
 };
 const requests=[];globalThis.__annotatorTestRequest=async options=>{requests.push(options.url);const metadata=/^https:\/\/archive\.org\/metadata\/(.+)$/.exec(options.url);
  if(metadata)return {status:200,headers:{},arrayBuffer:new TextEncoder().encode(JSON.stringify(items[metadata[1]]||{})).buffer};
  if(options.url==='https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf')return {status:200,headers:{},arrayBuffer:new TextEncoder().encode('%PDF-1.7 Alice\n').buffer};
  return {status:401,headers:{},arrayBuffer:new ArrayBuffer(0)};};
 const h=host();try{const asked=[];let reply='no';h.plugin.sourceApproval=async(url,kind)=>{asked.push([url,kind]);return reply;};
  const link='https://archive.org/details/AlicesAdventuresInWonderland/page/n5/mode/2up?q=rabbit',key='https://archive.org/details/AlicesAdventuresInWonderland';
  const note=h.add('Alice.md','The note as written',{'annotation-target':link}),again=h.add('Alice again.md','',{'annotation-target':'https://www.archive.org/details/AlicesAdventuresInWonderland'}),lentNote=h.add('Lent.md','',{'annotation-target':'https://archive.org/details/alicesadventure00carr'});
  await h.plugin.onload();
  // Not looked up yet: the note is an annotation note, and its key says an item is waiting.
  assert.equal(h.plugin.targetKey(note),`archive:${key}`);assert.equal(h.plugin.targetKey(again),`archive:${key}`);
  // Declined: archive.org is not asked, nothing is downloaded or kept.
  await assert.rejects(h.plugin.openNoteTarget(note),/was not allowed/);assert.deepEqual(asked,[[key,'archive.org']]);assert.deepEqual(requests,[]);assert.equal(h.opened.length,0);
  // Allowed: archive.org is asked once which files the item has, and the chosen file is downloaded without a second question.
  reply='yes';await h.plugin.openNoteTarget(note);
  assert.equal(asked.length,2);assert.deepEqual(requests,['https://archive.org/metadata/AlicesAdventuresInWonderland','https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf']);
  const file=h.opened[0].file;assert.ok(/^Annotator sources\/[0-9a-f]+\.pdf$/.test(file.path),file.path);assert.equal(new TextDecoder().decode(h.binaries.get(file.path)),'%PDF-1.7 Alice\n');
  // The note keeps the item link as written; the reader remembers the file it was found to mean.
  assert.equal(h.contents.get(note.path),'The note as written');await h.plugin.persistQueue;
  assert.deepEqual(h.plugin.data.archiveFiles,{[key]:'https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf'});
  assert.equal(h.plugin.data.remoteSources['https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf'],file.path);
  assert.equal(h.plugin.targetKey(note),file.path);assert.equal(h.plugin.targetKey(again),file.path,'the same item written another way is the same source');
  assert.equal(h.plugin.sourceTitle(file.path),'alice-in-wonderland');
  // Opened again, from either note: nothing is asked and nothing is fetched.
  await h.plugin.openNoteTarget(again);assert.equal(asked.length,2);assert.equal(requests.length,2);assert.equal(h.opened[h.opened.length-1].file,file);
  // A book archive.org lends: refused with the reason after one metadata request; its download is never tried.
  await assert.rejects(h.plugin.openNoteTarget(lentNote),/archive\.org lends this book \(Borrow\) rather than letting anyone download it, so it can't be downloaded/);
  assert.deepEqual(requests.slice(2),['https://archive.org/metadata/alicesadventure00carr']);assert.equal(h.plugin.targetKey(lentNote),'archive:https://archive.org/details/alicesadventure00carr');
  await h.plugin.persistQueue;assert.deepEqual(Object.keys(h.plugin.data.archiveFiles),[key]);assert.equal([...h.files.keys()].filter(path=>path.startsWith('Annotator sources/')).length,1);
  // Said as it is written: a refusal is an explanation, not an error, so the notice has no "Error: " before it. Something unexpected keeps its name.
  let since=Notice.messages.length;await h.plugin.openNoteTarget(lentNote).catch(error=>h.plugin.fail(error));
  assert.equal(lastNotice(Notice,since),"archive.org lends this book (Borrow) rather than letting anyone download it, so it can't be downloaded. Only books that archive.org lets anyone download can be opened from an archive.org link.");
  since=Notice.messages.length;h.plugin.fail(new TypeError('x is undefined'));assert.equal(lastNotice(Notice,since),'TypeError: x is undefined');
 }finally{h.dispose();}
 // After a restart the file found is still known, and what was kept is checked: an entry that is not an item's own file is dropped.
 const later=host();try{later.plugin.data={archiveFiles:{'https://archive.org/details/AlicesAdventuresInWonderland':'https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf','https://archive.org/details/other':'https://example.org/other.pdf'}};
  const note=later.add('Alice.md','',{'annotation-target':'https://archive.org/details/AlicesAdventuresInWonderland'});await later.plugin.onload();
  assert.equal(later.plugin.targetKey(note),'remote:https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf');
  assert.deepEqual(Object.keys(later.plugin.archiveFiles),['https://archive.org/details/AlicesAdventuresInWonderland']);
 }finally{later.dispose();}
});

// Sources read where they are (docs/dev/EXTERNAL_SOURCES_DESIGN.md). Obsidian 1.14.4 and later hand out a file outside
// the vault for a path that begins `file:`, as the stand-in below does from a real folder on disk.
async function placeHost(){
 const {externalFiles,ExternalFileStandIn}=await import('./.generated/plugin-boundary.mjs');
 const fs=nodeRequire('fs'),os=nodeRequire('os'),path=nodeRequire('path'),root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'annotator-place-')));
 const h=openHost();h.plugin.manifest={id:'obsidian-annotator'};h.plugin.desktopFiles=()=>fs;externalFiles(true);Platform.isDesktopApp=true;
 const lookups=[],inVault=h.app.vault.getAbstractFileByPath,read=h.app.vault.readBinary;
 h.app.vault.getAbstractFileByPath=p=>{if(/^file:/.test(p)){lookups.push(p);const real=p.slice(5);return fs.existsSync(real)&&fs.statSync(real).isFile()?new ExternalFileStandIn(p):null;}return inVault(p);};
 h.app.vault.readBinary=async file=>/^file:/.test(file.path)?new Uint8Array(fs.readFileSync(file.path.slice(5))).buffer:read(file);
 globalThis.__annotatorTestPdfJs=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:1,fingerprints:['x'],getPage:async()=>({getTextContent:async()=>({items:[{str:'Words'}]})})}),destroy:async()=>{}})});
 const asked=[];h.answer='yes';h.plugin.sourceApproval=async(url,kind,how,library)=>{asked.push({url,kind,how,library:!!library});return h.answer;};
 const put=(file,text='%PDF-1.7 in place')=>{const full=path.join(root,file);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,text);return full;};
 const copies=()=>[...h.files.keys()].filter(file=>file.startsWith('Annotator sources/')&&/\.\w+$/.test(file));
 return Object.assign(h,{fs,path,root,put,asked,lookups,copies,done(){externalFiles(false);Platform.isDesktopApp=false;Platform.isMacOS=false;Platform.isMobile=false;h.dispose();fs.rmSync(root,{recursive:true,force:true});}});
}
test('a Zotero link is read where it is: asked once for the file or its library on this device, nothing put into the vault, the note unchanged',async()=>{
 const h=await placeHost();try{
  const paper=h.put('Zotero/storage/IKUUN4F6/Paper.pdf'),other=h.put('Zotero/storage/ABCD2345/Other.pdf');
  const note=h.add('Z.md','Unchanged',{'annotation-target':'zotero://open-pdf/library/items/IKUUN4F6'}),second=h.add('O.md','',{'annotation-target':'zotero://open-pdf/library/items/ABCD2345'});
  await h.plugin.onload();h.plugin.display={...h.plugin.display,zoteroFolder:h.path.join(h.root,'Zotero')};
  h.answer='always';await h.plugin.openNoteTarget(note);
  const key='file:'+paper;
  assert.deepEqual(h.asked,[{url:key,kind:'pdf',how:'place',library:true}]);
  assert.equal(h.opened.at(-1).file.path,key);assert.equal(h.plugin.targetKey(note),key);
  assert.deepEqual(h.copies(),[]);assert.equal(h.contents.get(note.path),'Unchanged');assert.equal(h.fs.readFileSync(paper,'utf8'),'%PDF-1.7 in place');
  // The library was allowed on this device, not in the settings that sync: another of its files is read without a question.
  await h.plugin.openNoteTarget(second);assert.equal(h.asked.length,1);assert.equal(h.opened.at(-1).file.path,'file:'+other);
  assert.deepEqual(h.store.get('annotator-in-place').allowed,[`folder:file:${h.path.join(h.root,'Zotero/storage')}/`]);
  // Nothing in the settings that sync is kept under this computer's path of the file.
  await h.plugin.persist();assert.ok(!JSON.stringify(h.plugin.data.associations).includes(h.root));assert.ok(!JSON.stringify(h.plugin.data.positions||{}).includes(h.root));assert.ok(!JSON.stringify(h.plugin.data.approvedSources).includes(h.root));
  // A book's reading position is kept under the note's target as written, so it follows the vault to another computer.
  h.plugin.positions[h.plugin.keptKey(key)]={chapter:2,offset:0.5};await h.plugin.persist();assert.deepEqual(h.plugin.data.positions['target:zotero://open-pdf/library/items/IKUUN4F6'],{chapter:2,offset:0.5});
 }finally{h.done();}
});
test('read where it is, a file is bound to its note only once allowed here, as its disk matches names, and matching notes never asks the disk',async()=>{
 const h=await placeHost();try{
  const paper=h.put('Papers/Paper.pdf'),link=h.path.join(h.root,'Linked.pdf');h.fs.symlinkSync(paper,link);
  const note=h.add('Paper.md','',{'annotation-target':link}),key='file:'+paper;
  const leaves=[],leaf=file=>{const item=new WorkspaceLeaf();item.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(item.contentEl);item.app=h.app;item.view=new FileView(item);item.view.leaf=item;item.view.file=file;item.view.getViewType=()=>'pdf';item.view.viewer={child:{pdfViewer:{pdfViewer:null}}};leaves.push(item);return item;};
  h.app.workspace.getLeavesOfType=type=>type==='pdf'?leaves:type==='annotator-sidebar'?[{}]:[];
  h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  await h.plugin.onload();h.events.get('metadata:resolved')();
  // Written as a link, it is the file the link leads to: that is the key it is opened and annotated under.
  assert.equal(h.plugin.targetKey(note),'file:'+link);
  const {ExternalFileStandIn}=await import('./.generated/plugin-boundary.mjs'),shown=leaf(new ExternalFileStandIn(key));
  // Not allowed on this device yet: shown as Obsidian shows it.
  assert.equal(h.plugin.sourceKey(shown.view),null);
  await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file.path,key);assert.equal(h.plugin.targetKey(note),key);
  assert.equal(h.plugin.sourceKey(shown.view),key);
  // Restored at the next start, the tab shows the file's own path before any note was opened: the link the note writes is resolved then.
  h.plugin.resolvedPaths.clear();h.plugin.inPlace.clear();h.plugin.inPlaceStale=true;h.plugin.sourceKey(shown.view);await h.plugin.placeResolving;assert.equal(h.plugin.sourceKey(shown.view),key);assert.equal(h.plugin.targetKey(note),key);
  // On a Mac's disk a name in other letters' case is the same file.
  Platform.isMacOS=true;const upper=leaf(new ExternalFileStandIn('file:'+paper.replace('Paper.pdf','PAPER.pdf')));assert.equal(h.plugin.sourceKey(upper.view),key);
  Platform.isMacOS=false;assert.equal(h.plugin.sourceKey(upper.view),null);
  // Matching notes to an outside key is done on the keys alone.
  h.lookups.length=0;assert.equal(h.plugin.noteMatchesSource(note,key),true);assert.equal(h.plugin.noteMatchesSource(h.add('Else.md','',{'annotation-target':'Elsewhere.pdf'}),key),false);await h.plugin.loadNote(key);assert.deepEqual(h.lookups,[]);
  // Its note is used; no note is ever made for an outside file no note names, and nothing is written outside the vault.
  assert.equal(await h.plugin.ensureNote(key),note);await assert.rejects(h.plugin.ensureNote('file:'+h.path.join(h.root,'Unnamed.pdf')),/outside your vault/);
  for(const write of [()=>h.plugin.vaultWrite.create('file:'+h.path.join(h.root,'x.md'),''),()=>h.plugin.vaultWrite.createBinary(h.path.join(h.root,'x.pdf'),new ArrayBuffer(1)),()=>h.plugin.vaultWrite.modifyBinary(new ExternalFileStandIn(key),new ArrayBuffer(1)),()=>h.plugin.vaultWrite.process(new ExternalFileStandIn(key),text=>text),()=>h.plugin.vaultWrite.trash(new ExternalFileStandIn(key),false),()=>h.plugin.vaultWrite.createFolder('../out')])assert.throws(write,/Nothing is written outside the vault/);
  assert.deepEqual(h.fs.readdirSync(h.path.join(h.root,'Papers')),['Paper.pdf']);
 }finally{h.done();}
});
test('a note for some pages of a PDF read where it is goes beside its note and names the PDF as that note does',async()=>{
 const h=await placeHost();try{
  const paper=h.put('Book.pdf'),key='file:'+paper,note=h.add('Reading/Book part 1.md','',{'annotation-target':paper,'annotation-pages':'1-2'});
  await h.plugin.onload();await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file.path,key);
  const {ExternalFileStandIn}=await import('./.generated/plugin-boundary.mjs');
  const made=await h.plugin.makeRangeNote(key,new ExternalFileStandIn(key),{first:3,last:4},'Book part 2');
  assert.equal(made.path,'Reading/Book part 2.md');assert.ok(h.contents.get(made.path).includes(`annotation-target: ${JSON.stringify(paper)}`),h.contents.get(made.path));
  assert.deepEqual(h.fs.readdirSync(h.root),['Book.pdf']);
 }finally{h.done();}
});
test('Annotate a copy in the vault: chosen at the question or later, the copy is named by the note\'s target, wins everywhere, and a phone finds it by its name',async()=>{
 const h=await placeHost();try{
  const paper=h.put('Calibre/Jane Doe/A Book (7)/A Book.pdf','%PDF-1.7 the book');
  const note=h.add('Book.md','Unchanged',{'annotation-target':paper}),later=h.add('Later.md','Unchanged',{'annotation-target':h.put('Later.pdf','%PDF-1.7 later')});
  const {copyName}=await import('./.generated/readers/in-place.js');
  await h.plugin.onload();
  // At the question.
  h.answer='copy';await h.plugin.openNoteTarget(note);
  const copy=await copyName(paper,'pdf');assert.equal(h.opened.at(-1).file.path,copy);assert.deepEqual(h.copies(),[copy]);assert.equal(new TextDecoder().decode(h.binaries.get(copy)),'%PDF-1.7 the book');
  assert.equal(h.plugin.targetKey(note),copy);assert.equal(h.plugin.data.targetCopies[paper],copy);assert.equal(h.contents.get(note.path),'Unchanged');assert.equal(h.fs.readFileSync(paper,'utf8'),'%PDF-1.7 the book');
  // Later, on a source read where it is: from the very file being read.
  h.answer='yes';await h.plugin.openNoteTarget(later);const laterKey=h.plugin.targetKey(later);assert.match(laterKey,/^file:.*Later\.pdf$/);
  h.plugin.currentFile=laterKey;const command=h.plugin.commands.find(each=>each.id==='annotate-copy-in-vault');assert.equal(command.checkCallback(true),true);
  await h.plugin.annotateCopy(laterKey);const laterCopy=await copyName(laterKey.slice(5),'pdf');assert.equal(h.plugin.targetKey(later),laterCopy);assert.equal(h.opened.at(-1).file.path,laterCopy);
  h.plugin.currentFile=laterCopy;assert.equal(command.checkCallback(true),false);
  // A phone whose settings did not sync knows nothing of either copy, and finds it by the name the note's target gives it.
  h.plugin.targetCopies={};h.plugin.remoteSources={};Platform.isMobile=true;Platform.isDesktopApp=false;
  await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file.path,copy);
  // A file on a computer with no copy: said why, and what to do on the computer.
  await assert.rejects(h.plugin.openNoteTarget(h.add('None.md','',{'annotation-target':h.put('None.pdf')})),/phone or tablet cannot read it there\. On that computer, open the note and choose Annotate a copy in the vault/);
 }finally{h.done();}
});
test('a web address read where it is is downloaded to this computer\'s cache under its own name, never into the vault, and each download is kept apart',async()=>{
 const h=await placeHost();try{
  const cache=h.path.join(h.root,'Cache');h.plugin.cacheFolder=()=>cache;
  let bytes='%PDF-1.7 first',requests=0;globalThis.__annotatorTestRequest=async()=>{requests++;return {status:200,arrayBuffer:new TextEncoder().encode(bytes).buffer};};
  const url='https://example.org/papers/Attention%20is%20all%20you%20need.pdf',note=h.add('Web.md','Unchanged',{'annotation-target':url});
  await h.plugin.onload();assert.equal(h.plugin.targetKey(note),`remote:${url}`);
  await h.plugin.openNoteTarget(note);
  assert.deepEqual(h.asked,[{url,kind:'pdf',how:'place',library:false}]);assert.equal(requests,1);assert.deepEqual(h.copies(),[]);
  const key=h.opened.at(-1).file.path;assert.match(key,/^file:.*\/Cache\/[0-9a-f]{64}\/[0-9a-f]{64}\/Attention is all you need\.pdf$/);assert.equal(h.fs.readFileSync(key.slice(5),'utf8'),'%PDF-1.7 first');
  assert.equal(h.plugin.targetKey(note),key);assert.equal(h.store.get('annotator-in-place').downloads[url],key.slice(5));
  // Opened again: read from the cache, nothing fetched, nothing asked.
  await h.plugin.openNoteTarget(note);assert.equal(requests,1);assert.equal(h.asked.length,1);
  // A new download of the same address goes beside the first, which stays as it was (a tab may show it).
  bytes='%PDF-1.7 second';const next=await h.plugin.keepDownload(url,'pdf',url,new TextEncoder().encode(bytes).buffer);
  assert.notEqual(next,key);assert.equal(h.fs.readFileSync(key.slice(5),'utf8'),'%PDF-1.7 first');assert.equal(h.plugin.targetKey(note),next);
  // The cache emptied by the system: downloaded again on opening.
  h.fs.rmSync(cache,{recursive:true,force:true});await h.plugin.openNoteTarget(note);assert.equal(requests,2);assert.ok(h.fs.existsSync(h.plugin.targetKey(note).slice(5)));
  // Clear the download cache: nothing is shown in a tab here, so every download goes.
  await h.plugin.clearDownloadCache();assert.deepEqual(h.fs.readdirSync(cache),[]);assert.deepEqual(h.store.get('annotator-in-place').downloads,{});
  // An archive.org item is a web address too: its book is read where it is, not copied in.
  const book='https://archive.org/download/AlicesAdventuresInWonderland/alice.epub',alice=h.add('Alice.md','',{'annotation-target':'https://archive.org/details/AlicesAdventuresInWonderland'});
  h.plugin.archiveFiles['https://archive.org/details/AlicesAdventuresInWonderland']=book;bytes='PK\u0003\u0004 book';
  await h.plugin.openNoteTarget(alice);assert.match(h.opened.at(-1).file.path,/^file:.*\/alice\.epub$/);assert.deepEqual(h.copies(),[]);
 }finally{delete globalThis.__annotatorTestRequest;h.done();}
});
test('copies as 0.3 made them: with the setting, on an Obsidian without outside files, and on a phone, each asked as such',async()=>{
 const h=await placeHost();try{
  const {externalFiles}=await import('./.generated/plugin-boundary.mjs');
  const paper=h.put('Paper.pdf'),note=h.add('P.md','',{'annotation-target':paper}),url='https://example.org/a.pdf',web=h.add('W.md','',{'annotation-target':url});
  globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 web').buffer});
  await h.plugin.onload();
  h.plugin.display={...h.plugin.display,copySources:true};assert.match(h.plugin.targetKey(note),/^remote:file:/);await h.plugin.openNoteTarget(note);assert.equal(h.asked.at(-1).how,'copy');assert.ok(h.opened.at(-1).file.path.startsWith('Annotator sources/'));
  h.plugin.display={...h.plugin.display,copySources:false};externalFiles(false);assert.match(h.plugin.targetKey(web),/^remote:/);
  Platform.isMobile=true;Platform.isDesktopApp=false;await h.plugin.openNoteTarget(web);assert.equal(h.asked.at(-1).how,'phone');assert.ok(h.opened.at(-1).file.path.startsWith('Annotator sources/'));
 }finally{delete globalThis.__annotatorTestRequest;h.done();}
});
test('a file Obsidian opened from outside the vault can be annotated where it is, or as a copy, from its notice',async()=>{
 const {Notice}=await import('./.generated/plugin-boundary.mjs');
 const h=await placeHost();try{
  h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  const real=h.put('Downloads/Opened.pdf'),{ExternalFileStandIn}=await import('./.generated/plugin-boundary.mjs');
  const item=new WorkspaceLeaf();item.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(item.contentEl);item.app=h.app;item.view=new FileView(item);item.view.leaf=item;item.view.file=new ExternalFileStandIn('file:'+real);item.view.getViewType=()=>'pdf';item.view.viewer={child:{pdfViewer:{pdfViewer:null}}};
  const shownIn=[];item.openFile=async opened=>{shownIn.push(opened);item.view.file=opened;};
  h.app.workspace.getLeavesOfType=type=>type==='pdf'?[item]:type==='annotator-sidebar'?[{}]:[];h.app.workspace.getMostRecentLeaf=()=>item;
  const before=Notice.messages.length;await h.plugin.onload();h.events.get('metadata:resolved')();h.plugin.bindSources();
  const said=Notice.messages.slice(before).filter(message=>/outside your vault/.test(message.textContent??''));assert.equal(said.length,1);
  assert.deepEqual([...said[0].querySelectorAll('button')].map(button=>button.textContent),['Annotate where it is','Annotate a copy in the vault']);
  said[0].querySelector('button').click();for(let turn=0;turn<200&&!shownIn.length;turn++)await later(5);
  // A note names the file; the file is shown where it was, read where it is: no question (the press was the yes), no copy.
  assert.deepEqual(h.made,['Opened.md']);assert.equal(shownIn[0].path,'file:'+real);assert.deepEqual(h.copies(),[]);assert.equal(h.asked.length,0);
  assert.equal(h.plugin.baseSourceKey(item.view),'file:'+real);
 }finally{h.done();}
});

test('a note cannot reach outside an allowed library: a backslash path, or a link inside the library, is asked about as itself',async()=>{
 const h=await placeHost();try{
  const zotero=h.path.join(h.root,'Zotero'),paper=h.put('Zotero/storage/IKUUN4F6/Paper.pdf'),secret=h.put('Private/secret.pdf','%PDF-1.7 secret');
  h.fs.mkdirSync(h.path.join(zotero,'storage/LINK1234'));h.fs.symlinkSync(secret,h.path.join(zotero,'storage/LINK1234/Linked.pdf'));
  await h.plugin.onload();h.plugin.display={...h.plugin.display,zoteroFolder:zotero};
  h.answer='always';await h.plugin.openNoteTarget(h.add('Z.md','',{'annotation-target':'zotero://open-pdf/library/items/IKUUN4F6'}));assert.equal(h.opened.at(-1).file.path,'file:'+paper);assert.equal(h.asked.length,1);
  // Written with backslashes, a path on this Mac names a file of the library; Obsidian would read it as the file two folders up.
  h.answer='no';const sneaky=h.add('S.md','',{'annotation-target':h.path.join(zotero,'storage')+'/..\\..\\Private\\secret.pdf'});
  assert.ok(!/^file:/.test(h.plugin.targetKey(sneaky)),h.plugin.targetKey(sneaky));
  await assert.rejects(h.plugin.openNoteTarget(sneaky),/not allowed/);assert.equal(h.asked.length,2);assert.ok(!h.opened.some(each=>/secret/.test(each.file.path)));
  // A link inside the library to a file outside it: asked about as the file it leads to, and nothing about it is kept on a no.
  const linked=h.add('L.md','',{'annotation-target':'zotero://open-pdf/library/items/LINK1234'});
  await assert.rejects(h.plugin.openNoteTarget(linked),/not allowed/);assert.deepEqual(h.asked.at(-1),{url:'file:'+secret,kind:'pdf',how:'place',library:false});
  assert.ok(!h.store.get('annotator-in-place').allowed.some(item=>item.includes('Private')));assert.ok(!h.opened.some(each=>/secret/.test(each.file.path)));
  h.answer='yes';await h.plugin.openNoteTarget(linked);assert.equal(h.opened.at(-1).file.path,'file:'+secret);assert.ok(h.store.get('annotator-in-place').allowed.includes('file:'+secret));
 }finally{h.done();}
});
test('a copy in the vault named by the note\'s target is read on a computer that reads in place, though the settings never said so',async()=>{
 const h=await placeHost();try{
  const {copyName}=await import('./.generated/readers/in-place.js'),paper=h.put('Paper.pdf'),note=h.add('P.md','',{'annotation-target':paper}),copy=await copyName(paper,'pdf');
  h.add(copy);h.binaries.set(copy,new TextEncoder().encode('%PDF-1.7 copy').buffer);await h.plugin.onload();
  assert.equal(h.plugin.targetKey(note),copy);await h.plugin.openNoteTarget(note);assert.equal(h.opened.at(-1).file.path,copy);assert.equal(h.asked.length,0);
  // A web address with a download on this computer as well.
  const url='https://example.org/w.pdf',web=h.add('W.md','',{'annotation-target':url}),webCopy=await copyName(url,'pdf');h.plugin.keepPlaceDevice({...h.plugin.placeDevice(),downloads:{[url]:paper}});
  assert.match(h.plugin.targetKey(web),/^file:/);h.add(webCopy);h.binaries.set(webCopy,new TextEncoder().encode('%PDF-1.7 web').buffer);assert.equal(h.plugin.targetKey(web),webCopy);
 }finally{h.done();}
});
test('a yes to read a web source where it is is not a yes to copy it: a phone asks before it downloads into the vault',async()=>{
 const h=await placeHost();try{
  const cache=h.path.join(h.root,'Cache');h.plugin.cacheFolder=()=>cache;globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 web').buffer});
  const url='https://example.org/read.pdf',note=h.add('R.md','',{'annotation-target':url});await h.plugin.onload();
  await h.plugin.openNoteTarget(note);assert.equal(h.asked.length,1);await h.plugin.persist();const synced=structuredClone(h.plugin.data.approvedSources);
  // The settings sync to a phone, which has no download of its own.
  h.plugin.approvedSources=new Set(synced);Platform.isMobile=true;Platform.isDesktopApp=false;h.answer='no';
  await assert.rejects(h.plugin.openNoteTarget(note),/not allowed/);assert.deepEqual(h.asked.at(-1),{url,kind:'pdf',how:'phone',library:false});assert.deepEqual(h.copies(),[]);
  h.answer='yes';await h.plugin.openNoteTarget(note);assert.equal(h.copies().length,1);
 }finally{delete globalThis.__annotatorTestRequest;h.done();}
});
test('a yes 0.3.2 kept for a web address still means a yes to download it into the vault, here and on a phone, and is saved as 0.3.2 wrote it',async()=>{
 const h=await placeHost();try{
  const cache=h.path.join(h.root,'Cache');h.plugin.cacheFolder=()=>cache;let requests=0;globalThis.__annotatorTestRequest=async()=>{requests++;return {status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 web').buffer};};
  const url='https://example.org/old.pdf',site='https://example.net/any.pdf',note=h.add('Old.md','',{'annotation-target':url}),other=h.add('Site.md','',{'annotation-target':site});
  // The settings as 0.3.2 left them: a yes for an address, an "always from" a site, and a file 0.3.1 kept (not kept since 0.3.2).
  const kept=[url,'origin:https://example.net'];h.plugin.data={approvedSources:[...kept,'file:///Users/someone/Old.pdf']};await h.plugin.onload();
  await h.plugin.persist();assert.deepEqual(h.plugin.data.approvedSources,kept,'loaded and saved unchanged, for 0.3.2 to read');
  // On this computer, read where it is: no question (as 0.3.3), nothing put into the vault.
  await h.plugin.openNoteTarget(note);await h.plugin.openNoteTarget(other);assert.deepEqual(h.asked,[]);assert.equal(requests,2);assert.deepEqual(h.copies(),[]);
  // On a phone the settings sync to, or with copies on: downloaded into the vault without a question, as 0.3.2 did.
  Platform.isMobile=true;Platform.isDesktopApp=false;
  await h.plugin.openNoteTarget(note);await h.plugin.openNoteTarget(other);assert.deepEqual(h.asked,[]);assert.equal(h.copies().length,2);
  await h.plugin.persist();for(const item of kept)assert.ok(h.plugin.data.approvedSources.includes(item));
  assert.equal(h.plugin.data.approvedSources.some(item=>item.includes('file:')),false);
 }finally{delete globalThis.__annotatorTestRequest;h.done();}
});
test('a yes to read a web address where it is is kept as place:, which no version takes for a yes to download it into the vault',async()=>{
 const h=await placeHost();try{
  const cache=h.path.join(h.root,'Cache');h.plugin.cacheFolder=()=>cache;globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7 web').buffer});
  const url='https://example.org/read.pdf',site='https://example.net/one.pdf',again='https://example.net/two.pdf';
  const note=h.add('R.md','',{'annotation-target':url}),one=h.add('One.md','',{'annotation-target':site}),two=h.add('Two.md','',{'annotation-target':again});
  h.plugin.data={approvedSources:['copy:https://example.com/copied.pdf']};await h.plugin.onload();
  h.answer='yes';await h.plugin.openNoteTarget(note);h.answer='always';await h.plugin.openNoteTarget(one);assert.equal(h.asked.length,2);
  await h.plugin.openNoteTarget(two);assert.equal(h.asked.length,2,'"always from" the site answers another address there');
  await h.plugin.persist();const synced=structuredClone(h.plugin.data.approvedSources);
  assert.deepEqual([...synced].sort(),['copy:https://example.com/copied.pdf',`place:${url}`,'place:origin:https://example.net']);
  // 0.3.2 reads only an address alone, or origin: and a site, as a yes to download into the vault: none is here.
  const old=new Set(synced),allowedBy032=address=>old.has(address)||old.has(`origin:${new URL(address).origin}`);
  assert.equal([url,site,again].some(allowedBy032),false);
  // Nor does a phone of this version take it so: it asks before it downloads into the vault.
  h.plugin.approvedSources=new Set(synced);Platform.isMobile=true;Platform.isDesktopApp=false;h.answer='no';
  await assert.rejects(h.plugin.openNoteTarget(note),/not allowed/);await assert.rejects(h.plugin.openNoteTarget(two),/not allowed/);
  assert.deepEqual(h.asked.slice(-2).map(asked=>asked.how),['phone','phone']);assert.deepEqual(h.copies(),[]);
 }finally{delete globalThis.__annotatorTestRequest;h.done();}
});
test('paths no one allowed here are not asked of the disk, not even to match a tab',async()=>{
 const h=await placeHost();try{
  const asked=[],files=h.fs;h.plugin.desktopFiles=()=>({...files,realpathSync:path=>{asked.push(path);return files.realpathSync(path);}});
  const promises=await h.plugin.desktopFileSystem();h.plugin.desktopFileSystem=()=>({...promises,realpath:async path=>{asked.push(path);return promises.realpath(path);}});
  h.add('Far.md','',{'annotation-target':'/net/far-away-host/share/paper.pdf'});
  const {ExternalFileStandIn}=await import('./.generated/plugin-boundary.mjs'),item=new WorkspaceLeaf();item.view=new FileView(item);item.view.leaf=item;item.view.file=new ExternalFileStandIn('file:'+h.put('Shown.pdf'));item.view.getViewType=()=>'pdf';
  await h.plugin.onload();h.events.get('metadata:resolved')();assert.equal(h.plugin.sourceKey(item.view),null);await h.plugin.placeResolving;
  assert.deepEqual(asked.filter(path=>/far-away-host/.test(path)),[]);
 }finally{h.done();}
});
test('a book read where it is finds its reading position when its tab is restored, before any note is read',async()=>{
 const h=await placeHost();try{
  const book=h.put('Calibre/Jane Doe/A Book (7)/A Book.epub','PK\u0003\u0004'),key='file:'+book,note=h.add('B.md','',{'annotation-target':book});
  await h.plugin.onload();await h.plugin.openNoteTarget(note);h.plugin.positions[h.plugin.keptKey(key)]={chapter:3,offset:25};await h.plugin.persist();
  // The next start: a plugin that has read no note yet is asked by the restored tab where it was.
  const saved=structuredClone(h.plugin.data),store=h.store,second=await placeHost();try{
   for(const [name,value] of store)second.store.set(name,value);second.plugin.data=saved;await second.plugin.onload();
   assert.equal(second.plugin.inPlace.size,0);assert.equal(second.plugin.keptKey(key),`target:${book}`);assert.deepEqual(second.plugin.positions[second.plugin.keptKey(key)],{chapter:3,offset:25});
  }finally{second.done();}
 }finally{h.done();}
});

// Open with Annotator, on an Obsidian that reads files where they are. Tabs are kept as Obsidian keeps them, so that a
// tab already showing a file can be found again.
function withTabs(h){
 const tabs=[];
 h.app.workspace.getLeaf=()=>{const leaf=new WorkspaceLeaf();leaf.app=h.app;leaf.view=new FileView(leaf);leaf.view.leaf=leaf;leaf.view.getViewType=()=>'pdf';
  leaf.openFile=async file=>{leaf.view.file=file;h.opened.push({file,leaf});};
  leaf.setViewState=async state=>{leaf.view.file=h.app.vault.getAbstractFileByPath(state.state.file);leaf.view.getViewType=()=>state.type;h.opened.push({file:leaf.view.file,leaf,type:state.type});};
  tabs.push(leaf);return leaf;};
 h.app.workspace.iterateAllLeaves=fn=>tabs.forEach(fn);const shown=[];h.app.workspace.setActiveLeaf=leaf=>shown.push(leaf);
 return {tabs,shown};
}
test('a file handed over with this computer\'s key is read where it is at once: no question, a note where new notes go, and its tab is reused',async()=>{
 const h=await placeHost();try{
  const {tabs,shown}=withTabs(h);let questions=0;h.plugin.openApproval=async()=>{questions++;return 'no';};
  const paper=h.put('Downloads/A paper #1 50%.pdf'),untouched=h.fs.statSync(paper).mtimeMs;h.newNotes.path='Inbox';
  await h.plugin.onload();const key=h.plugin.newOpenKey();
  await h.fire({source:paper,key});
  // No folder question and no copy question: the key is the yes, as a press of Annotate where it is would be.
  assert.equal(questions,0);assert.deepEqual(h.asked,[]);
  assert.deepEqual(h.made,['Inbox/A paper 1 50%.md']);assert.equal(h.metadata.get('Inbox/A paper 1 50%.md').frontmatter['annotation-target'],paper);
  assert.equal(h.opened.at(-1).file.path,'file:'+paper);assert.deepEqual(h.copies(),[]);assert.equal(tabs.length,1);
  // Allowed on this device, for that file only, as Annotate where it is allows it; no folder is.
  assert.deepEqual(h.store.get('annotator-in-place').allowed,['file:'+paper]);assert.deepEqual(h.store.get('annotator-open-with').folders,[]);
  // In the tab, Annotate a copy in the vault is there, as for any source read where it is.
  h.plugin.currentFile='file:'+paper;assert.equal(h.plugin.commands.find(each=>each.id==='annotate-copy-in-vault').checkCallback(true),true);
  // The same file again: its tab is shown, no second tab, no second note, no question.
  await h.fire({source:paper,key});assert.equal(tabs.length,1);assert.equal(shown.at(-1),tabs[0]);assert.deepEqual(h.made,['Inbox/A paper 1 50%.md']);assert.equal(questions+h.asked.length,0);
  // A tab Obsidian restored at the next start, which the plugin did not open, is found too.
  h.plugin.leafCollections.clear();await h.fire({source:'file://'+paper.split('/').map(encodeURIComponent).join('/'),key});assert.equal(tabs.length,1);
  // Every kind of book the reader opens, read where it is in the book reader.
  const books=[['Novel.fb2','<?xml version="1.0"?><FictionBook/>'],['Zipped.fb2.zip','PK'],['Packaged.fb3','PK'],['Kindle.azw3','x'],['Old.mobi','x'],['Book.epub','PK']].map(([name,body])=>h.put('Books/'+name,body));
  for(const book of books){await h.fire({source:book,key});assert.equal(h.opened.at(-1).file.path,'file:'+book,book);}
  // FictionBooks and Kindle books by name in the book reader; an EPUB as Obsidian opens it, in the same reader.
  assert.deepEqual(h.opened.slice(-6).map(each=>each.type),[...Array(5).fill('annotator-native-epub'),undefined]);assert.equal(tabs.length,7);assert.deepEqual(h.copies(),[]);assert.equal(questions+h.asked.length,0);
  assert.deepEqual(h.made.slice(1),['Inbox/Novel.md','Inbox/Zipped.md','Inbox/Packaged.md','Inbox/Kindle.md','Inbox/Old.md','Inbox/Book.md']);
  // Without the key nothing is read, asked or made, whatever the address says.
  const made=h.made.length,opened=h.opened.length;await h.fire({source:h.put('Downloads/Other.pdf')});await h.fire({source:h.put('Downloads/Other.pdf'),key:key+'x'});
  assert.equal(h.made.length,made);assert.equal(h.opened.length,opened);
  // Nothing outside the vault was written or changed.
  assert.equal(h.fs.statSync(paper).mtimeMs,untouched);assert.deepEqual(h.fs.readdirSync(h.path.join(h.root,'Downloads')).sort(),['A paper #1 50%.pdf','Other.pdf']);
 }finally{h.done();}
});
test('a file copied in before, a file allowed before, and a folder allowed for copies all keep working when files are read where they are',async()=>{
 const h=await placeHost();try{
  withTabs(h);let questions=0;h.plugin.openApproval=async()=>{questions++;return 'folder';};
  const copied=h.put('Kept/Copied.pdf','%PDF-1.7 copied'),allowed=h.put('Zotero/storage/AAAA1111/Allowed.pdf'),fresh=h.put('Kept/Fresh.pdf');
  await h.plugin.onload();const key=h.plugin.newOpenKey();
  // As 0.3.4 left them: a copy made by address, a folder allowed for copies, and a file allowed to be read where it is.
  h.plugin.display={...h.plugin.display,copySources:true};await h.fire({source:copied,key});assert.equal(questions,1);const copy=h.opened.at(-1).file.path;assert.ok(copy.startsWith('Annotator sources/'));
  h.plugin.display={...h.plugin.display,copySources:false};h.store.set('annotator-in-place',{allowed:['file:'+allowed],downloads:{},names:{}});h.plugin.placeKept=null;
  // The copy is still what is shown for that file; nothing is asked.
  await h.fire({source:copied,key});assert.equal(h.opened.at(-1).file.path,copy);assert.equal(questions,1);
  // The file allowed before keeps its allowance, and is read where it is.
  await h.fire({source:allowed,key});assert.equal(h.opened.at(-1).file.path,'file:'+allowed);assert.ok(h.store.get('annotator-in-place').allowed.includes('file:'+allowed));
  // Another file of the folder allowed for copies is read where it is (no question), and the folder stays listed for where copies are made.
  await h.fire({source:fresh,key});assert.equal(h.opened.at(-1).file.path,'file:'+fresh);assert.equal(questions,1);assert.deepEqual(h.store.get('annotator-open-with').folders,[h.path.join(h.root,'Kept')]);
  assert.equal(h.copies().length,1);assert.deepEqual(h.asked,[]);
 }finally{h.done();}
});
test('where files cannot be read where they are (an older Obsidian, or copies chosen), a file handed over is copied in after the folder question, as before',async()=>{
 const h=await placeHost();try{
  const {externalFiles}=await import('./.generated/plugin-boundary.mjs');
  withTabs(h);const asked=[];let answer='no';h.plugin.openApproval=async path=>{asked.push(path);return answer;};
  const paper=h.put('Downloads/Paper.pdf'),book=h.put('Downloads/Novel.fb2','<?xml version="1.0" encoding="utf-8"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><description><title-info><book-title>Novel</book-title></title-info></description><body><section><p>Words.</p></section></body></FictionBook>');
  await h.plugin.onload();const key=h.plugin.newOpenKey();
  externalFiles(false);
  await h.fire({source:paper,key});assert.deepEqual(asked,[paper]);assert.deepEqual(h.made,[]);assert.equal(h.opened.length,0);
  answer='file';await h.fire({source:paper,key});assert.equal(asked.length,2);assert.ok(h.opened.at(-1).file.path.startsWith('Annotator sources/'));
  // A FictionBook is copied in as one, under its own ending.
  await h.fire({source:book,key});assert.equal(asked.length,3);assert.match(h.opened.at(-1).file.path,/^Annotator sources\/[0-9a-f]{64}\.fb2$/);assert.equal(h.opened.at(-1).type,'annotator-native-epub');
  // With copies chosen in the settings, on an Obsidian that could read in place: the same question.
  externalFiles(true);h.plugin.display={...h.plugin.display,copySources:true};answer='no';await h.fire({source:h.put('Downloads/Third.pdf'),key});assert.equal(asked.length,4);
 }finally{h.done();}
});
test('an address for a file of the vault shows the tab it is open in, and opens a FictionBook or a Kindle book in the book reader',async()=>{
 const h=openHost();try{
  const {tabs,shown}=withTabs(h);h.plugin.manifest={id:'obsidian-annotator'};
  const pdf=h.add('Papers/Paper.pdf'),fb2=h.add('Books/Novel.fb2.zip'),kindle=h.add('Books/Book.azw3');await h.plugin.onload();
  await h.fire({file:'Papers/Paper.pdf'});await h.fire({file:'Papers/Paper.pdf'});assert.equal(tabs.length,1);assert.equal(shown.at(-1),tabs[0]);assert.equal(h.opened.length,1);
  await h.fire({file:'Books/Novel.fb2.zip'});assert.equal(h.opened.at(-1).file,fb2);assert.equal(h.opened.at(-1).type,'annotator-native-epub');
  await h.fire({file:'Books/Book.azw3'});assert.equal(h.opened.at(-1).file,kindle);await h.fire({file:'Books/Book.azw3'});assert.equal(tabs.length,3);
 }finally{h.dispose();}
});
test('the settings say whether Open with Annotator is installed by reading files alone: the module that runs programs is not loaded for it',async()=>{
 const fs=nodeRequire('fs'),os=nodeRequire('os'),path=nodeRequire('path'),home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'annotator-state-'))),h=openHost();
 try{h.plugin.manifest={id:'obsidian-annotator'};await h.plugin.onload();
  const place={system:'linux',bin:path.join(home,'bin'),applications:path.join(home,'apps'),script:path.join(home,'bin/open-with-annotator'),entry:path.join(home,'apps/open-with-annotator.desktop')};
  let loaded=0;h.plugin.openWithPlace=()=>place;h.plugin.openWithFiles=()=>fs.promises;h.plugin.openWithTools=()=>{loaded++;throw new Error('child_process was loaded');};
  assert.equal(await h.plugin.openWithState(),'none');
  const {linuxScript}=await import('./.generated/readers/open-with.js');fs.mkdirSync(place.bin);fs.writeFileSync(place.script,linuxScript({vault:h.plugin.openVaultName(),key:h.plugin.newOpenKey()}));
  assert.equal(await h.plugin.openWithState(),'here');h.plugin.newOpenKey();assert.equal(await h.plugin.openWithState(),'other');
  assert.equal(loaded,0);
  // A press is what loads it.
  await assert.rejects(h.plugin.installOpenWith(),/child_process was loaded/);assert.equal(loaded,1);
 }finally{h.dispose();fs.rmSync(home,{recursive:true,force:true});}
});

// Titles from a property ("Show titles from this property"): only what is shown changes.
function dressed(h){const w=h.dom.window,p=w.HTMLElement.prototype;p.empty=function(){this.replaceChildren();};p.addClass=function(...names){this.classList.add(...names);};p.setText=function(text){this.textContent=text;};p.createEl=function(tag,o={}){const e=w.document.createElement(tag);if(o.text)e.textContent=o.text;if(o.cls)e.className=o.cls;for(const[k,v]of Object.entries(o.attr||{}))e.setAttribute(k,v);this.append(e);return e;};p.createDiv=function(o){return this.createEl('div',o);};p.createSpan=function(o){return this.createEl('span',o);}; Object.getPrototypeOf(p).setCssStyles = function (styles) { Object.assign(this.style, styles); };return w;}
/** A PDF in a tab as Obsidian has one: its view names the file, its tab says what the leaf says, and an annotation note names it. */
function titledPdf(h,frontmatter){
 const pdf=h.add('Annotator sources/3f9a1c.pdf'),note=h.add('Reading/Cached paper.md','Prose that stays.\n',{'annotation-target':pdf.path,...frontmatter});
 h.dom.window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 const leaves=[];class Leaf extends WorkspaceLeaf{constructor(file){super();this.contentEl=h.dom.window.document.createElement('div');h.dom.window.document.body.append(this.contentEl);this.app=h.app;this.view=new FileView(this);this.view.file=file;this.view.getViewType=()=>'pdf';this.view.titleEl=h.dom.window.document.createElement('div');this.view.titleEl.setAttribute('contenteditable','true');this.view.titleEl.textContent=file.basename;this.view.viewer={child:{pdfViewer:{pdfViewer:{currentPageNumber:1,pdfDocument:{fingerprints:['titlefixture'],numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:'A passage'}]})})}}}}};this.tabHeaderInnerTitleEl=h.dom.window.document.createElement('div');this.tabHeaderInnerTitleEl.textContent=file.basename;}}
 const leaf=new Leaf(pdf);leaves.push(leaf);let windowTitled=0;
 h.app.workspace.getLeavesOfType=type=>type==='pdf'?leaves:type==='annotator-sidebar'?[{}]:[];h.app.workspace.iterateAllLeaves=fn=>{for(const each of leaves)if(fn(each))break;};h.app.workspace.getMostRecentLeaf=()=>leaf;h.app.workspace.updateTitle=()=>windowTitled++;
 const renamed=[];h.app.fileManager={renameFile:async(...args)=>renamed.push(args),processFrontMatter:async(...args)=>renamed.push(args)};h.app.vault.rename=async(...args)=>renamed.push(args);
 return {pdf,note,leaf,leaves,renamed,windowTitled:()=>windowTitled,changed:async(values)=>{Object.assign(h.metadata.get(note.path).frontmatter,values);for(const [key,value] of Object.entries(values))if(value===undefined)delete h.metadata.get(note.path).frontmatter[key];h.events.get('metadata:changed')(note);await h.plugin.loads.get(pdf.path);for(let i=0;i<5;i++)await new Promise(resolve=>setTimeout(resolve,0));}};
}
test('with a property for titles named, a source\'s tab, the window and the sidebar say its note\'s title; the editable header keeps the file\'s name, and nothing is written',async()=>{
 const h=host();try{
  const s=titledPdf(h,{title:'Attention Is All You Need'}),w=dressed(h),before=h.contents.get(s.note.path);
  h.plugin.data={nativeDisplay:{titleProperty:'title'}};await h.plugin.onload();h.plugin.bindSources();await h.plugin.loadNote(s.pdf.path);
  assert.equal(h.plugin.display.titleProperty,'title');assert.equal(h.plugin.bindings.get(s.leaf.view).file,s.pdf.path);
  // The tab and the window (both the leaf's display text) say the title; Obsidian's own view, and its field that renames the file, keep the file's name.
  assert.equal(s.leaf.getDisplayText(),'Attention Is All You Need');assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'Attention Is All You Need');assert.ok(s.windowTitled()>0);
  assert.equal(s.leaf.view.getDisplayText(),'3f9a1c');assert.equal(s.leaf.view.titleEl.textContent,'3f9a1c');
  // The sidebar's heading.
  const content=w.document.createElement('div');w.document.body.append(content);h.plugin.currentFile=s.pdf.path;const sidebar=new AnnotationView({contentEl:content,app:h.app},h.plugin);h.app.workspace.getLeavesOfType=type=>type==='pdf'?s.leaves:type==='annotator-sidebar'?[{view:sidebar}]:[];sidebar.show();
  const heading=()=>content.querySelector('.annotator-head-name').textContent;assert.equal(heading(),'Attention Is All You Need');
  // Changed in the note's properties: everything follows, through the metadata cache's changed event.
  await s.changed({title:'Attention, revised'});
  assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'Attention, revised');assert.equal(heading(),'Attention, revised');
  // A list gives its first words, a link the words it shows.
  await s.changed({title:['', '[[Papers/Vaswani 2017|Transformers]]','Second']});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'Transformers');assert.equal(heading(),'Transformers');
  // Taken out of the note: today's names again (the tab the file's, the sidebar the note's).
  await s.changed({title:undefined});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');assert.equal(heading(),'Cached paper');
  await s.changed({title:'   '});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c','a property that says nothing is no title');
  await s.changed({title:'Back again'});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'Back again');
  // The setting emptied: file names everywhere, at once.
  await h.plugin.setDisplay({titleProperty:''});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');sidebar.show();assert.equal(heading(),'Cached paper');assert.equal(h.plugin.data.nativeDisplay.titleProperty,'');
  await h.plugin.setDisplay({titleProperty:'TITLE'});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'Back again','a property is found by its name in any case, as Obsidian treats property names');
  // Nothing was renamed or written: the note is as it was, and no file was asked to change.
  assert.deepEqual(s.renamed,[]);assert.equal(h.contents.get(s.note.path),before);assert.ok(h.files.has('Annotator sources/3f9a1c.pdf'));
  // Unloaded, the plugin takes its wrapping of the tab's name off again, and the tab names the file.
  for(const fn of h.plugin.cleanups.splice(0).reverse())fn();
  assert.equal(s.leaf.getDisplayText(),'3f9a1c');assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');
 }finally{h.dispose();}
});
test('without the setting, or for a note without the property, every name is the one it was',async()=>{
 const h=host();try{
  const s=titledPdf(h,{title:'Attention Is All You Need'});await h.plugin.onload();h.plugin.bindSources();await h.plugin.loadNote(s.pdf.path);
  assert.equal(h.plugin.display.titleProperty,'','empty unless the reader names a property');
  assert.equal(s.leaf.getDisplayText(),'3f9a1c');assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');assert.equal(h.plugin.noteName(s.note),'Cached paper');assert.equal(h.plugin.sourceNoteTitle(s.pdf.path),'');
  await s.changed({title:'Something else'});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');
  // Named, but the note has no such property: the same.
  await h.plugin.setDisplay({titleProperty:'shorttitle'});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');assert.equal(h.plugin.noteName(s.note),'Cached paper');
  // A number is words (YAML reads "title: 1984" as one); anything else is not.
  await s.changed({shorttitle:1984});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'1984');
  await s.changed({shorttitle:{nested:'no'}});assert.equal(s.leaf.tabHeaderInnerTitleEl.textContent,'3f9a1c');
  await s.changed({shorttitle:true});assert.equal(h.plugin.noteName(s.note),'Cached paper');
 }finally{h.dispose();}
});
test('the list of annotated sources, the search of all annotations, a video\'s tab and header, a book\'s tab and Citations name notes by their titles, falling back to their names',async()=>{
 const h=host();const {create}=await import('./.generated/codec.mjs');const {LibrarySwitcher,AnnotationSearch,scanAnnotations,scanLibrary,EpubView,CitationsView}=await import('./.generated/plugin-boundary.mjs');try{
  const w=dressed(h),row={id:'a1',uri:'urn:x-pdf:t',text:'Why attention',tags:['ml'],target:[{source:'urn:x-pdf:t',selector:[{type:'TextQuoteSelector',exact:'scaled dot-product'}]}]};
  h.add('paper.pdf');h.add('book.epub');
  const titled=h.add('paper.pdf.annotations.md',create('',row),{'annotation-target':'paper.pdf',title:'[[Attention Is All You Need]]'}),plain=h.add('book.epub.annotations.md',create('',{...row,id:'b1'}),{'annotation-target':'book.epub'});
  h.app.vault.cachedRead=h.app.vault.read;h.plugin.data={nativeDisplay:{titleProperty:'title'}};await h.plugin.onload();
  const library=await scanLibrary(h.plugin);assert.ok(library.every(entry=>!entry.problem));assert.deepEqual(library.map(entry=>[entry.note.path,entry.title]).sort(),[['book.epub.annotations.md','book'],['paper.pdf.annotations.md','Attention Is All You Need']]);
  const hits=await scanAnnotations(h.plugin);assert.deepEqual(hits.map(hit=>[hit.id,hit.title]).sort(),[['a1','Attention Is All You Need'],['b1','book']]);
  // Shown by its title, a note is still found by its name.
  const search=new AnnotationSearch(h.plugin,hits,()=>{});const text=hit=>search.getItemText(hit);assert.match(text(hits.find(hit=>hit.id==='a1')),/Attention Is All You Need paper$/);assert.match(text(hits.find(hit=>hit.id==='b1')),/ book$/);
  const switcher=new LibrarySwitcher(h.plugin,library),item=w.document.createElement('div');switcher.renderSuggestion({item:library.find(entry=>entry.note===titled)},item);assert.equal(item.querySelector('.suggestion-title').textContent,'Attention Is All You Need');
  // A video's note is its view's file: its tab, its header and its toolbar say its title, and follow it.
  const video=h.add('Talk.md','',{'annotation-target-type':'video','annotation-target':'https://youtu.be/M7lc1UVf-VE',title:'The talk'}),leaf={contentEl:w.document.createElement('div'),app:h.app},view=new VideoView(leaf,{title:file=>h.plugin.noteTitle(file)});view.file=video;view.titleEl=w.document.createElement('div');view.titleEl.textContent='Talk';view.contentEl.createDiv({cls:'annotator-video-toolbar'}).createEl('h2',{text:view.getDisplayText()});
  assert.equal(view.getDisplayText(),'The talk');view.retitle();assert.equal(view.titleEl.textContent,'The talk');
  h.metadata.get(video.path).frontmatter.title='The talk, again';view.retitle();assert.equal(view.titleEl.textContent,'The talk, again');assert.equal(view.contentEl.querySelector('h2').textContent,'The talk, again');
  delete h.metadata.get(video.path).frontmatter.title;view.retitle();assert.equal(view.titleEl.textContent,'Talk');
  // A header that can be typed in renames its file: it is never written.
  view.titleEl.setAttribute('contenteditable','true');h.metadata.get(video.path).frontmatter.title='Not here';view.retitle();assert.equal(view.titleEl.textContent,'Talk');
  // A book: its note's title first, then the book's own title, then its file's name.
  const book=Object.create(EpubView.prototype);book.callbacks={title:()=>h.plugin.noteTitle(titled)};book.book={title:'The book says'};book.file={basename:'book'};
  assert.equal(book.getDisplayText(),'Attention Is All You Need');book.callbacks={title:()=>''};assert.equal(book.getDisplayText(),'The book says');book.book=null;assert.equal(book.getDisplayText(),'book');
  // Citations names the note of the PDF it is about.
  const content=w.document.createElement('div');w.document.body.append(content);const citations=new CitationsView({contentEl:content,app:h.app},h.plugin);citations.app=h.app;citations.contentEl=content;citations.closed=false;citations.source='paper.pdf';h.plugin.notes.set('paper.pdf',{note:titled,records:[]});citations.retitle();
  assert.equal(content.querySelector('.annotator-citation-source').textContent,'Attention Is All You Need');
  h.plugin.notes.set('paper.pdf',{note:plain,records:[]});citations.retitle();assert.equal(content.querySelector('.annotator-citation-source').textContent,'book');
 }finally{h.dispose();}
});

// Issue: an address handed over from a browser (the bookmarklet) opens where it goes. And: the folder for copies.
const {OpenAddress,attachmentFolder,folderChoices,HandedView}=await import('./.generated/plugin-boundary.mjs');
const {copyFolder,copyFolders,copyName,copyNameNow,DEFAULT_COPY_FOLDER}=await import('./.generated/readers/in-place.js');
test('a handed-over address is routed by what it is, from the address alone where it can be, else by what its server says',()=>{
 const {routeOf,routeByType}=OpenAddress;
 const cases={
  'https://example.org/papers/attention.pdf':'pdf','https://example.org/papers/attention.PDF/':'pdf','https://arxiv.org/pdf/1706.03762':'unknown',
  'https://example.org/books/moby-dick.epub':'epub',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ':'video','https://youtu.be/dQw4w9WgXcQ?t=42':'video','https://www.youtube.com/shorts/dQw4w9WgXcQ':'video',
  'https://example.org/blog/a-post':'unknown','https://www.youtube.com/@channel':'unknown','https://example.org/feed':'unknown'
 };
 for(const [url,route] of Object.entries(cases))assert.equal(routeOf(url),route,url);
 for(const [type,route] of Object.entries({'application/pdf':'pdf','application/pdf; charset=binary':'pdf','application/epub+zip':'epub','text/html; charset=utf-8':'web','':'web','application/octet-stream':'web','video/mp4':'web'}))assert.equal(routeByType(type),route,type);
});
test('the rules for a handed-over address: https only, no password, a length limit, no key written into a note; an address on the reader\'s own network is like any other',()=>{
 const {checkAddress,sharedAddress,handedTitle,bookmarklet,waitingWords,keyedQuery}=OpenAddress;
 assert.deepEqual(checkAddress('https://example.org/a.pdf#page=3'),{url:'https://example.org/a.pdf'});
 for(const bad of ['http://example.org/a.pdf','https://reader:secret@example.org/a.pdf','https://reader@example.org/a.pdf','http://192.168.1.20:8080/a.pdf','file:///etc/passwd','javascript:alert(1)','obsidian://open?vault=x','',' ',42,null,undefined,'https://example.org/'+'a'.repeat(4000)])
  assert.ok('refused' in checkAddress(bad),String(bad).slice(0,60));
 // A home server, by its address or its name, on a port of its own: taken as it is.
 for(const own of ['https://192.168.1.20:8443/a.pdf','https://localhost:8443/a.pdf','https://nas.home.arpa:8443/report.pdf','https://upload.example.org:8443/file.pdf','https://printer/a','https://[::1]:8443/a'])assert.deepEqual(checkAddress(own),{url:own},own);
 for(const keyed of ['https://files.example/a.pdf?token=abcdef12','https://x.example/a.pdf?X-Amz-Signature=abcdef12','https://x.example/a.pdf?auth=abcd'])assert.equal(keyedQuery(keyed),true,keyed);
 assert.equal(keyedQuery('https://arxiv.org/pdf/1706.03762?v=7'),false);
 assert.equal(sharedAddress('A good read\nhttps://example.org/post?id=7.'),'https://example.org/post?id=7');
 assert.equal(sharedAddress('https://youtu.be/dQw4w9WgXcQ'),'https://youtu.be/dQw4w9WgXcQ');
 for(const none of ['no address here','http://example.org/x','see http://localhost/x',null,'x'.repeat(30000)])assert.equal(sharedAddress(none),null,String(none).slice(0,30));
 assert.equal(handedTitle('Attention\u0000 Is\nAll   You Need'),'Attention Is All You Need');assert.equal(handedTitle('x'.repeat(5000)).length,200);assert.equal(handedTitle(7),'');
 const code=bookmarklet("Ann's vault & notes");
 assert.equal(code,"javascript:(()=>{location.href='obsidian://annotator-open?vault=Ann%27s%20vault%20%26%20notes&url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title.slice(0,200))})()");
 assert.doesNotMatch(code,/key/);
 for(const route of ['pdf','epub','video','web','unknown'])for(const phone of [false,true]){const words=waitingWords(route,'example.org',phone);assert.match(words.text,/Nothing has been fetched/);assert.match(words.button,/example\.org/);if(route!=='web')assert.match(words.text,/makes a note|gets a note/,route);}
 assert.match(waitingWords('web','example.org',true).text,/reading copy/);assert.match(waitingWords('web','example.org',false).text,/Web viewer/);
});
function addressHost(){
 const h=openHost(),states=[],detached=[],requests=[],probes=[],asked=[],websites=[],copies=[];
 h.app.vault.create=async(path,text)=>{if(h.files.has(path))throw new Error('File already exists.');h.made.push(path);const file=h.add(path,text,{}),front={};
  for(const line of (/^---\n([\s\S]*?)\n---/.exec(text)?.[1]||'').split('\n')){const at=line.indexOf(': ');if(at>0){const raw=line.slice(at+2);try{front[line.slice(0,at)]=JSON.parse(raw);}catch{front[line.slice(0,at)]=raw;}}}
  h.metadata.delete(path);setTimeout(()=>h.metadata.set(path,{frontmatter:front}),30);return file;};
 const leaves=[],revealed=[];
 const leaf=()=>{const made={view:null,setViewState:async state=>{states.push(state);if(state.type==='annotator-handed'){made.view=Object.create(HandedView.prototype);made.view.url=state.state.url;made.view.route=state.state.route;}else made.view={};},openFile:async file=>h.opened.push({file,leaf:made}),detach:()=>{detached.push(made);made.gone=true;}};leaves.push(made);return made;};
 const sidebar=h.app.workspace.getLeavesOfType;h.app.workspace.getLeavesOfType=type=>type==='annotator-handed'?leaves.filter(each=>!each.gone&&each.view instanceof HandedView):sidebar(type);
 h.app.workspace.getLeaf=()=>leaf();h.app.workspace.revealLeaf=async at=>{revealed.push(at);};
 globalThis.__annotatorTestRequest=async options=>{requests.push(options);return {status:200,headers:{'content-type':'application/pdf'},arrayBuffer:new TextEncoder().encode('%PDF-1.7 handed over').buffer};};
 // Where an address leads: each step asked (HEAD) by the test's own table.
 h.hops={};
 h.plugin.addressTools=()=>({head:async url=>{probes.push(url);if(h.hops[url])return h.hops[url];if(h.said===null)return null;return {status:200,location:null,type:h.said===undefined?'text/html':h.said.type};}});
 h.plugin.sourceApproval=async(url,kind,how)=>{asked.push({url,kind,how});return 'yes';};
 h.plugin.openWebsite=async(url,newLeaf,at)=>{websites.push({url,at});};
 h.plugin.saveReadingCopy=async url=>{copies.push(url);};
 return Object.assign(h,{states,detached,requests,probes,asked,websites,copies,leaf,leaves,revealed,ready:async()=>{await h.plugin.onload();}});
}
test('without this device’s key, a handed-over address only waits in a tab for a press: nothing fetched, asked or made, whatever it is, and the wait survives a restart',async()=>{
 const h=addressHost();try{await h.ready();const key=h.plugin.newOpenKey();
  for(const [url,route] of [['https://example.org/paper.pdf','pdf'],['https://www.youtube.com/watch?v=dQw4w9WgXcQ','video'],['https://example.org/post','unknown'],['https://example.org/book.epub','epub']]){
   const before=h.states.length;await h.fire({url,title:'The page\u0007 title'});await h.fire({url,key:key+'x',title:'The page title'});
   // One address waits in one tab, and a link's title is not taken: nothing a link without the key says names a note.
   assert.equal(h.states.length,before+1,url);const state=h.states.at(-1);assert.equal(state.type,'annotator-handed');assert.deepEqual(state.state,{url,route});
  }
  assert.equal(h.requests.length,0,'nothing was fetched');assert.equal(h.probes.length,0,'no server was asked what anything is');assert.deepEqual(h.made,[],'no note was made');assert.deepEqual(h.asked,[]);assert.deepEqual(h.websites,[]);assert.deepEqual(h.copies,[]);
  // The tab keeps the address, the route and the title in its state: a restart, or a tab first shown later, waits again.
  dressed(h);const mount=()=>{const v=new HandedView({app:h.app},{open:async(...args)=>{v.pressed.push(args);},phone:()=>false});v.pressed=[];v.contentEl=h.dom.window.document.createElement('div');v.leaf={};return v;};
  const view=mount();await view.setState({url:'https://example.org/paper.pdf',route:'pdf',title:'Paper'},{});assert.deepEqual(view.getState(),{url:'https://example.org/paper.pdf',route:'pdf'},'a title in the state is not kept');
  const restored=mount();await restored.setState(view.getState(),{});const text=restored.contentEl.textContent;
  assert.match(text,/Another app asked to open a PDF/);assert.match(text,/Nothing has been fetched/);assert.match(text,/https:\/\/example\.org\/paper\.pdf/);
  assert.deepEqual(restored.pressed,[],'nothing before the press');restored.contentEl.querySelector('button.mod-cta').click();await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(restored.pressed,[['https://example.org/paper.pdf','pdf','',restored.leaf]]);
  const odd=mount();await odd.setState({url:'http://example.org/x',route:'pdf'},{});assert.equal(odd.contentEl.textContent,'','an http address is not shown, nor pressed for');
  const other=mount();await other.setState({url:'https://example.org/x',route:'anything'},{});assert.equal(other.getState().route,'unknown');
  // Refused addresses are said, and nothing is opened.
  const states=h.states.length,since=Notice.messages.length;
  for(const url of ['http://example.org/paper.pdf','https://me:pw@example.org/paper.pdf','http://192.168.0.4/paper.pdf','https://'+'a'.repeat(4100)+'.org/x'])await h.fire({url,key});
  assert.equal(h.states.length,states);assert.equal(Notice.messages.length-since,4,'with the key, each is said');assert.equal(h.requests.length,0);
  await h.fire({url:'https://example.org/a.pdf',source:'/x.pdf',key});assert.equal(h.states.length,states);
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('pressed for (or keyed), a PDF is read through a note made for it, in the waiting tab, with no second question; the next time its note is found',async()=>{
 const h=addressHost();try{await h.ready();const key=h.plugin.newOpenKey();
  const url='https://example.org/papers/attention.pdf',tab=h.leaf();
  await h.plugin.openAddress(url,'pdf','Attention Is All You Need: a/b',tab);
  assert.deepEqual(h.made,['Attention Is All You Need a b.md']);const note=h.files.get(h.made[0]);
  assert.equal(h.metadata.get(note.path).frontmatter['annotation-target'],url);assert.equal(h.metadata.get(note.path).frontmatter['annotation-target-type'],undefined);
  assert.equal(h.asked.length,0,'the press was the yes: no second question');assert.ok(h.plugin.approvedSources.has(`copy:${url}`));
  const shown=h.opened.at(-1);assert.equal(shown.leaf,tab,'shown in the tab that waited');assert.match(shown.file.path,/^Annotator sources\/[0-9a-f]{64}\.pdf$/);
  await h.fire({url,key});assert.equal(h.made.length,1);assert.equal(h.opened.at(-1).file,shown.file);
  h.said={type:'application/pdf'};await h.fire({url:'https://arxiv.org/pdf/1706.03762',key,title:'Attention'});
  assert.ok(h.probes.includes('https://arxiv.org/pdf/1706.03762'));const typed=h.files.get(h.made.at(-1));assert.equal(h.metadata.get(typed.path).frontmatter['annotation-target-type'],'pdf');
  const before=h.made.length;await assert.rejects(h.plugin.openAddress('https://files.example/paper.pdf?token=abcdef123456','pdf'),/personal key/);assert.equal(h.made.length,before);
  globalThis.__annotatorTestRequest=async()=>({status:404,headers:{},arrayBuffer:new ArrayBuffer(0)});
  await assert.rejects(h.plugin.openAddress('https://example.org/gone.pdf','pdf','Gone'));assert.ok(h.trashed.includes('Gone.md'));
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('pressed for, a video gets a note by its own address and plays; any other page opens in the Web viewer, and on a phone as a reading copy',async()=>{
 const h=addressHost();try{await h.ready();
  const tab=h.leaf();await h.plugin.openAddress('https://youtu.be/dQw4w9WgXcQ?si=shared123&t=42','video','',tab);
  const note=h.files.get(h.made[0]);assert.equal(note.path,'YouTube video dQw4w9WgXcQ.md');
  const front=h.metadata.get(note.path).frontmatter;assert.equal(front['annotation-target'],'https://www.youtube.com/watch?v=dQw4w9WgXcQ');assert.equal(front['annotation-target-type'],'video');
  assert.equal(h.states.at(-1).type,'annotator-native-video');assert.equal(h.states.at(-1).state.file,note.path);
  await h.plugin.openAddress('https://www.youtube.com/watch?v=dQw4w9WgXcQ','video','Another title');assert.equal(h.made.length,1);assert.equal(h.states.at(-1).state.file,note.path);
  // Unknown: its server says what it is; a page opens in the Web viewer, in the tab that waited; no answer to HEAD is a page too.
  h.said={type:'text/html; charset=utf-8'};const waited=h.leaf();await h.plugin.openAddress('https://example.org/post','unknown','',waited);assert.deepEqual(h.websites,[{url:'https://example.org/post',at:waited}]);
  h.said=null;await h.plugin.openAddress('https://example.org/other','unknown');assert.equal(h.websites.at(-1).url,'https://example.org/other');
  assert.equal(h.made.length,1,'no note is made for a web page before its first highlight');
  // A phone has no Web viewer: a reading copy, and the tab that waited closes.
  Platform.isMobile=true;const phone=h.leaf();phone.view=Object.create(HandedView.prototype);await h.plugin.openAddress('https://example.org/post','web','',phone);
  assert.deepEqual(h.copies,['https://example.org/post']);assert.deepEqual(h.detached,[phone]);
 }finally{Platform.isMobile=false;delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('text shared to Obsidian on a phone offers Annotate in Annotator, under the shared text, and opens the address at once; a share without an address adds nothing',async()=>{
 const h=addressHost();try{await h.ready();
  const menu=()=>{const items=[];return {items,addItem(build){const item={setTitle(t){item.title=t;return item;},setIcon(){return item;},setSection(s){item.section=s;return item;},onClick(run){item.run=run;return item;}};build(item);items.push(item);return this;}};};
  const shared=menu();h.events.get('receive-text-menu')(shared,'Attention Is All You Need\nhttps://youtu.be/dQw4w9WgXcQ');assert.deepEqual(shared.items.map(item=>[item.title,item.section]),[['Annotate in Annotator: youtu.be','title']],'the host is said before anything is asked');
  shared.items[0].run();for(let i=0;i<40&&!h.made.length;i++)await new Promise(resolve=>setTimeout(resolve,10));await new Promise(resolve=>setTimeout(resolve,50));assert.equal(h.made[0],'Attention Is All You Need.md','the shared title names the note');
  for(const text of ['just words','http://example.org/a','https://u:p@example.org/a']){const none=menu();h.events.get('receive-text-menu')(none,text);assert.deepEqual(none.items,[],text);}
  {const own=menu();h.events.get('receive-text-menu')(own,'https://10.1.1.1:8443/a');assert.equal(own.items[0].title,'Annotate in Annotator: 10.1.1.1','a home server shared from a phone is offered too');}
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('the folder for copies: chosen, made where missing, remembered once used; copies already made are found where they are, in the old default and every folder used before',async()=>{
 // What the setting holds: a folder of the vault, or the default.
 for(const [given,kept] of [['  Library//Copies/ ','Library/Copies'],['Library\\Copies','Library/Copies'],['/Sources/','Sources'],['',DEFAULT_COPY_FOLDER],['../outside',DEFAULT_COPY_FOLDER],['.obsidian/x',DEFAULT_COPY_FOLDER],['a/./b',DEFAULT_COPY_FOLDER],['C:/x',DEFAULT_COPY_FOLDER],['a #b',DEFAULT_COPY_FOLDER],[7,DEFAULT_COPY_FOLDER],['x'.repeat(300),DEFAULT_COPY_FOLDER]])assert.equal(copyFolder(given),kept,String(given));
 assert.deepEqual(copyFolders('B',['A','B','Annotator sources']),['B','A','Annotator sources']);assert.equal(DEFAULT_COPY_FOLDER,'Annotator sources');
 assert.match(await copyName('https://example.org/a.pdf','pdf','Library/Copies'),/^Library\/Copies\/[0-9a-f]{64}\.pdf$/);assert.equal(copyNameNow('https://example.org/a.pdf','pdf','Library/Copies'),await copyName('https://example.org/a.pdf','pdf','Library/Copies'));
 assert.match(copyNameNow('x','pdf'),/^Annotator sources\//);
 // Obsidian's attachment folder is suggested first where it is one folder; hidden folders never.
 for(const [setting,folder] of [['Attachments','Attachments'],['/Files/','Files'],['/',null],['./',null],['./assets',null],['',null],[undefined,null]])assert.equal(attachmentFolder(setting),folder,String(setting));
 assert.deepEqual(folderChoices(['Papers/Copies','Attachments','Papers','.obsidian','.trash/x','/'],'',"Attachments"),['Attachments','Papers','Papers/Copies']);
 assert.deepEqual(folderChoices(['Papers/Copies','Attachments','Papers'],'cop','Attachments'),['Papers/Copies']);
 const h=host();try{const url='https://example.org/document.pdf',note=h.add('Remote.md','',{'annotation-target':url}),made=[];
  const createFolder=h.app.vault.createFolder;h.app.vault.createFolder=async path=>{made.push(path);return createFolder(path);};
  globalThis.__annotatorTestRequest=async()=>({status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer});
  // An old copy, in the old default folder: made before the folder could be chosen.
  const old='https://example.org/old.pdf',oldCopy=h.add(copyNameNow(old,'pdf')),oldNote=h.add('Old.md','',{'annotation-target':old});
  await h.plugin.onload();await h.plugin.setDisplay({copyFolder:' Library/Copies/ '});assert.equal(h.plugin.display.copyFolder,'Library/Copies');
  assert.equal(h.plugin.targetKey(oldNote),oldCopy.path,'a copy in the old default is still read');
  await h.plugin.openNoteTarget(note);const copy=h.opened.at(-1).file;assert.match(copy.path,/^Library\/Copies\/[0-9a-f]{64}\.pdf$/);assert.deepEqual(made,['Library','Library/Copies']);
  assert.deepEqual(h.plugin.data.nativeDisplay.copyFoldersUsed,['Library/Copies']);assert.equal(h.plugin.data.nativeDisplay.copyFolder,'Library/Copies');
  // Another folder is chosen: nothing is moved, and the copy is found where it is, even on a device that kept no record of it.
  await h.plugin.setDisplay({copyFolder:'Elsewhere'});assert.ok(h.files.has(copy.path));
  delete h.plugin.targetCopies[url];delete h.plugin.remoteSources[url];assert.equal(h.plugin.targetKey(note),copy.path);
  assert.equal(h.plugin.targetKey(oldNote),oldCopy.path);
  // Typed nonsense is the default; the folders used are still looked in.
  await h.plugin.setDisplay({copyFolder:'../x'});assert.equal(h.plugin.display.copyFolder,'Annotator sources');assert.equal(h.plugin.targetKey(note),copy.path);
  // A device whose settings never synced knows neither the copy nor its folder: before downloading again, the copy is found by its name wherever it is, and its folder remembered.
  let requests=0;globalThis.__annotatorTestRequest=async()=>{requests++;return {status:200,arrayBuffer:new TextEncoder().encode('%PDF-1.7\n').buffer};};
  h.app.vault.getFiles=()=>[...h.files.values()].filter(file=>file instanceof TFile);const parent=copy.parent;copy.parent={path:'Library/Copies'};
  h.plugin.display.copyFoldersUsed=[];delete h.plugin.targetCopies[url];delete h.plugin.remoteSources[url];assert.equal(h.plugin.targetKey(note),'remote:'+url);
  await h.plugin.openNoteTarget(note);assert.equal(requests,0,'nothing downloaded again');assert.equal(h.opened.at(-1).file,copy);assert.deepEqual(h.plugin.display.copyFoldersUsed,['Library/Copies']);assert.equal(h.plugin.targetKey(note),copy.path);copy.parent=parent;
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
// The security review of the bookmarklet (before 0.3.7): one test for each finding.
const {settleAddress,nodeHops,HOP_LIMIT}=await import('./.generated/plugin-boundary.mjs');
const {markdownWords,newNoteText}=await import('./.generated/readers/note-template.js');
test('review 1: where an address leads is followed step by step, each step checked: no http, no password, five steps at most',async()=>{
 const table=hops=>({head:async url=>hops[url]??{status:200,location:null,type:'application/pdf'}});
 const to=location=>({status:302,location,type:''});
 assert.deepEqual(await settleAddress('https://a.example/doc',table({'https://a.example/doc':to('/files/doc.pdf')})),{url:'https://a.example/files/doc.pdf',type:'application/pdf',steps:1});
 for(const [where,why] of [['http://192.168.1.1/admin',/one it does not open/],['http://b.example/doc.pdf',/one it does not open/],['https://me:pw@b.example/x',/one it does not open/]])
  await assert.rejects(settleAddress('https://evil.example/doc',table({'https://evil.example/doc':to(where)})),why,where);
 // A step on the reader's own network is followed like any other.
 assert.deepEqual(await settleAddress('https://a.example/doc',table({'https://a.example/doc':to('https://nas.home.arpa:8443/doc.pdf')})),{url:'https://nas.home.arpa:8443/doc.pdf',type:'application/pdf',steps:1});
 // Round and round, or on and on: given up.
 const loop={};for(let i=0;i<10;i++)loop[`https://a.example/${i}`]=to(`https://a.example/${i+1}`);
 await assert.rejects(settleAddress('https://a.example/0',table(loop)),/too many times/);assert.equal(HOP_LIMIT,5);
 // No answer to HEAD: the address as it is, with no type.
 assert.deepEqual(await settleAddress('https://a.example/x',{head:async()=>null}),{url:'https://a.example/x',type:'',steps:0});
});
test('review 1: on a computer each step is asked with Node, following nothing, on the port the address names',async()=>{
 const asked=[];
 const node={https:{request:(options,answered)=>{asked.push(options);const events={};const request={on:(name,heard)=>{events[name]=heard;},end:()=>{if(options.hostname==='down.example')return events.error?.(new Error('ECONNREFUSED'));answered({statusCode:301,headers:{location:'/next','content-type':'text/html'},resume(){}});},destroy(){}};return request;}}};
 const tools=nodeHops(node);
 assert.deepEqual(await tools.head('https://a.example/doc?x=1'),{status:301,location:'/next',type:'text/html'});
 assert.equal(asked[0].method,'HEAD');assert.equal(asked[0].path,'/doc?x=1');assert.equal(asked[0].protocol,'https:');
 assert.equal(asked[0].port,undefined);await tools.head('https://nas.home.arpa:8443/r.pdf');assert.equal(asked[1].port,8443);assert.equal(asked[1].hostname,'nas.home.arpa');
 assert.equal(await tools.head('https://down.example/doc'),null,'no answer: null');
});
test('review 1 and 2: pressed for, a redirect to http opens nothing, one to the reader\'s own server is followed; an address with a key opens nothing on any route, a phone’s reading copy included',async()=>{
 const h=addressHost();try{await h.ready();
  h.hops['https://evil.example/doc.pdf']={status:302,location:'http://192.168.1.1/router.pdf',type:''};
  await assert.rejects(h.plugin.openAddress('https://evil.example/doc.pdf','pdf'),/one it does not open/);
  h.hops['https://evil.example/page']={status:302,location:'https://me:pw@b.example/',type:''};
  await assert.rejects(h.plugin.openAddress('https://evil.example/page','unknown'),/one it does not open/);
  assert.deepEqual(h.made,[]);assert.equal(h.requests.length,0,'nothing was downloaded');assert.deepEqual(h.websites,[]);
  // A redirect that stays on the internet: the address it ends at is the one read and written.
  h.hops['https://short.example/p']={status:301,location:'https://files.example/paper.pdf',type:''};
  await h.plugin.openAddress('https://short.example/p','unknown');const note=h.files.get(h.made[0]);assert.equal(h.metadata.get(note.path).frontmatter['annotation-target'],'https://files.example/paper.pdf');
  // The reader's own server, on a port of its own, by name or by address: read like any other.
  for(const own of ['https://nas.home.arpa:8443/report.pdf','https://192.168.1.20:8443/scan.pdf']){const before=h.made.length;await h.plugin.openAddress(own,'pdf');assert.equal(h.made.length,before+1,own);assert.equal(h.metadata.get(h.files.get(h.made.at(-1)).path).frontmatter['annotation-target'],own);}
  // A key in the address, or in where it leads: refused before anything is read, on every route.
  h.hops['https://short.example/k']={status:302,location:'https://cdn.example/page?token=abcdef123456',type:''};
  for(const [url,route] of [['https://x.example/a.pdf?token=abcdef12','pdf'],['https://x.example/page?auth=abcd1234','web'],['https://x.example/page?sig=abcd1234','unknown'],['https://short.example/k','web']])
   await assert.rejects(h.plugin.openAddress(url,route),/personal key/,url);
  Platform.isMobile=true;await assert.rejects(h.plugin.openAddress('https://x.example/page?session=abcd1234','web'),/personal key/);assert.deepEqual(h.copies,[],'no reading copy holds the key');
  // Shared on a phone, the same: said, and nothing kept.
  const menu={items:[],addItem(build){const item={setTitle(){return item;},setIcon(){return item;},setSection(){return item;},onClick(run){item.run=run;return item;}};build(item);this.items.push(item);return this;}};
  h.events.get('receive-text-menu')(menu,'https://x.example/page?token=abcdef12345');const since=Notice.messages.length;menu.items[0].run();await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(Notice.messages.slice(since).some(said=>/personal key/.test(String(said))));assert.deepEqual(h.copies,[]);
 }finally{Platform.isMobile=false;delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('review 3: links without the key cannot flood: one tab per address, three wait at most (the oldest gives way), the focus is taken once in ten seconds, and refusals are said once a minute',async()=>{
 const h=addressHost();try{await h.ready();
  await h.fire({url:'https://a.example/1.pdf'});await h.fire({url:'https://a.example/1.pdf'});
  assert.equal(h.plugin.app.workspace.getLeavesOfType('annotator-handed').length,1,'the same address twice: one tab');assert.equal(h.revealed.length,2,'the second time, the tab already there is shown');
  assert.equal(h.states[0].active,true);
  for(const n of [2,3,4,5])await h.fire({url:`https://a.example/${n}.pdf`});
  const waiting=h.plugin.app.workspace.getLeavesOfType('annotator-handed').map(leaf=>leaf.view.getState().url);
  assert.deepEqual(waiting,['https://a.example/3.pdf','https://a.example/4.pdf','https://a.example/5.pdf']);
  assert.equal(h.states.slice(1).every(state=>state.active===false),true,'no tab after the first took the focus');
  const since=Notice.messages.length;for(const url of ['http://a.example/x','http://10.0.0.1/x','https://a:b@c.example/','javascript:alert(1)'])await h.fire({url});
  assert.ok(Notice.messages.length-since<=1,'said once a minute at most');
  // After a restart, no more wait than may.
  for(const n of [6,7])await (h.leaf()).setViewState({type:'annotator-handed',state:{url:`https://a.example/${n}.pdf`,route:'pdf'}});
  assert.equal(h.plugin.app.workspace.getLeavesOfType('annotator-handed').length,5);h.plugin.trimWaiting();assert.equal(h.plugin.app.workspace.getLeavesOfType('annotator-handed').length,3);
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
test('review 4 (reversed in 0.3.8): an address on this computer or the reader\'s own network is not treated apart: it waits for a press like any other',()=>{
 const {checkAddress}=OpenAddress;
 for(const url of ['https://localhost./','https://router./x','https://nas.local./','https://router.lan./','https://foo.home.arpa:8443/','https://127.0.0.1./','https://example.org./'])
  assert.ok('url' in checkAddress(url),url);
});
test('review 5: a title or an address is plain words in a new note: no code, link, embed, tag, comment or Dataview and Templater markup; one line in the properties',()=>{
 const evil='Paper `$= dv.el("b", app.vault.adapter.basePath)` [[Secret]] ![[x]] <% tp.file %> #tag %%c%% =x= | a\n# Heading';
 const words=markdownWords(evil);
 assert.doesNotMatch(words,/(^|[^\\])[`$[\]<>|#%=!]/,'every mark is escaped');assert.doesNotMatch(words,/\n/);
 assert.equal(markdownWords('- a list? 1. no'),'\\- a list? 1. no');assert.equal(markdownWords('Plain words, 2026'),'Plain words, 2026');
 const text=newNoteText({target:'https://x.example/`$=x`.pdf',title:evil,date:'2026-11-19',template:'---\ntags: [paper]\nsummary: {{title}} more\n---\n# {{title}}\nFrom {{target}}\n'});
 const [, head, body]=/^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
 assert.equal(head.split('\n').length,3,'the title stays on one line in the properties');assert.doesNotMatch(head,/\n# Heading/);
 assert.match(body,/^# Paper \\`\\\$\\= dv\.el\("b", app\.vault\.adapter\.basePath\)\\` \\\[\\\[Secret\\\]\\\] \\!\\\[\\\[x\\\]\\\] \\<\\% tp\.file \\%\\> \\#tag/m);
 assert.match(body,/From https:\/\/x\.example\/\\`\\\$\\=x\\`\.pdf/);
 // The note's target property itself is the address as it is (a YAML string), so that the note reads it.
 assert.match(head,/^annotation-target: "https:\/\/x\.example\/`\$=x`\.pdf"$/m);
});
test('review 6: the address is checked again at the press, whatever the waiting tab’s state says (it may come from a synced workspace)',async()=>{
 const h=addressHost();try{await h.ready();
  for(const url of ['http://192.168.1.10/a.pdf','http://example.org/a.pdf','https://u:p@example.org/a.pdf'])
   await assert.rejects(h.plugin.openAddress(url,'pdf'),/https only/,url);
  await assert.rejects(h.plugin.openAddress('http://10.0.0.1/watch','video'),/https only/);
  assert.deepEqual(h.made,[]);assert.deepEqual(h.probes,[],'nothing was asked');
 }finally{delete globalThis.__annotatorTestRequest;h.dispose();}
});
