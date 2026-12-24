/* Role-specific portrait controller boards for the existing Couch Party relay. */
export function installFlagshipPhone({gameKey,send}) {
  const $=id=>document.getElementById(id);
  const css=document.createElement('link');css.rel='stylesheet';
  css.href=new URL('./flagship-controller.css',import.meta.url).href;document.head.append(css);
  const root=document.createElement('div');root.className='flagship';
  root.setAttribute('aria-label','Live on Air production desk');
  $('controls').append(root);
  let info=null,key='',timerNode=null;
  const box=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  function panel(role,title,description){
    const node=box('section','flag-board');
    node.append(box('span','role-badge',role.toUpperCase()),box('h3','',title));
    if(description)node.append(box('p','sub',description));
    root.append(node);
    return node;
  }
  function grid(parent){const g=box('div','flag-grid');parent.append(g);return g;}
  function action(parent,label,name,value,description,disabled=false,primary=false){
    const b=box('button',primary?'primary':'',label);b.type='button';
    if(description)b.append(box('small','',description));
    b.disabled=Boolean(disabled);
    b.addEventListener('click',()=>{
      if(!info||b.disabled)return;
      send({[gameKey]:{action:name,...(value===undefined?{}:{value})}});
      navigator.vibrate?.(17);
    });
    parent.append(b);return b;
  }
  const visualTitles=['Giraffe at city hall','Enormous traffic duck','The potato moon','Penguin procession','Sock storm','Pigeon press conference'];
  function choices(parent,caption,items,name,current){
    parent.append(box('p','flag-choose',caption));
    const g=grid(parent);
    items.forEach((label,i)=>action(g,(i===current?'● ':'○ ')+label,name,i,undefined,false,i===current));
  }
  function airView(){
    if(info.anchorNext)root.append(box('div','flag-anchor-next','🎙 '+info.anchorNext));
    if(info.roles.some(role=>role.id==='anchor')){
      const p=panel('ANCHOR · LIVE ON THE FLOOR',info.phase==='live'?'You are on air.':'Your moment is coming.','Speak aloud to the room, not to your phone. Treat every surprise as legitimate news.');
      p.append(box('div','flag-alert',info.phase==='live'?'Your job: tell the story as though you genuinely believe every word.':'During production, practice delivering the headline with complete confidence.'));
      if(info.phase==='live')action(grid(p),'PIVOT TO BREAKING UPDATE','rescue',undefined,'A gentle rescue if you get stuck',!info.canRescue,true);
    }
    for(const role of info.roles.filter(r=>r.id!=='anchor')){
      const p=panel(role.name,role.name,role.id==='editor'?'Choose the story, then rewrite it live.':
        role.id==='graphics'?'Control the evidence photo and the words viewers actually see.':
        role.id==='director'?'Cut cameras, hit breaking news, and schedule the least timely commercials.':
        'Write the next words the anchor must say with a straight face.');
      if(role.id==='editor'){
        if(info.phase==='prep')choices(p,'SELECT A TOP STORY',info.stories,'story',info.story);
        if(info.phase==='live')action(grid(p),'SEND A BREAKING UPDATE','twist',undefined,'Add one impossible new fact',!info.canTwist,true);
      }
      if(role.id==='graphics'&&['prep','live'].includes(info.phase)){
        choices(p,'PICK THE VISUAL EVIDENCE',visualTitles,'visual',info.visual);
        choices(p,'PICK THE LOWER THIRD',info.lowers,'lower',info.lower);
      }
      if(role.id==='director'&&['prep','live'].includes(info.phase)){
        const g=grid(p);
        action(g,'CUT THE CAMERA','cut',undefined,'Switch the broadcast framing',false,true);
        if(info.phase==='live'){
          action(g,'BREAKING NEWS','breaking',undefined,'Flash the urgent bulletin',!info.canBreak);
          action(g,'GO TO COMMERCIAL','ad',undefined,'One wildly inappropriate ad',!info.canAd);
        }else p.append(box('div','flag-message','Camera changes appear on the shared screen. Interruptions unlock when transmission starts.'));
      }
      if(role.id==='prompter'&&['prep','live'].includes(info.phase)){
        choices(p,'SEND A PROMPTER LINE',info.prompts,'prompt',info.prompt);
      }
    }
    if(info.phase==='reveal'){
      if(info.roles.some(r=>r.id!=='anchor')){
        const p=panel('PRODUCER PANEL','Did they sell the story?','Grade the anchors on confidence and inventiveness, not objective truth.');
        if(info.voted)p.append(box('div','flag-message','Your rating is in. Check the shared screen for the reveal.'));
        else {
          const v=box('div','flag-vote');
          [['1','Remarkably dubious'],['2','Mostly believable'],['3','Award-winning nonsense']].forEach(([n,t])=>{
            const b=box('button');b.append(box('b','',n),box('span','',t));
            b.addEventListener('click',()=>{send({air:{action:'vote',value:Number(n)}});navigator.vibrate?.(20);});
            v.append(b);
          });
          p.append(v);
        }
      }else root.append(box('div','flag-message','Presenters: enjoy the post-broadcast review. The crew is voting.'));
    }
  }
  function update(next){
    info=next;
    if(!info||typeof info!=='object')return;
    $('player').textContent=info.player||'Connected';
    $('status').textContent='PNN PRODUCTION · '+(info.roles||[]).map(r=>r.name).join(' / ');
    $('hint').textContent=info.hint||'Look at the shared screen for the next cue.';
    if(timerNode&&info.phase!=='lobby'&&info.phase!=='final')timerNode.textContent=Math.max(0,info.remaining)+'s REMAINING';
    const nextKey=JSON.stringify({
      phase:info.phase,round:info.round,roles:info.roles,
      story:info.story,visual:info.visual,lower:info.lower,prompt:info.prompt,
      canTwist:info.canTwist,canBreak:info.canBreak,canAd:info.canAd,canRescue:info.canRescue,
      voted:info.voted,hint:info.hint,result:info.result,anchorNext:info.anchorNext
    });
    if(key===nextKey)return;
    key=nextKey;root.replaceChildren();
    const top=box('section','flag-top');
    top.append(box('span','flag-overline','PNN / LIVE PRODUCTION CONSOLE'));
    top.append(box('h2','',(info.phase==='live'?'YOU ARE LIVE.':info.phase==='prep'?'BUILD THE BROADCAST':info.phase==='reveal'?'THE BIG REVEAL':info.phase==='final'?'THAT’S A WRAP.':'The studio is waiting.')));
    const time=box('div','flag-time');time.append(box('span','','BROADCAST '+info.round+' / '+(info.rounds||3)));
    timerNode=box('strong','',info.phase==='lobby'||info.phase==='final'?'':Math.max(0,info.remaining)+'s REMAINING');time.append(timerNode);top.append(time);
    top.append(box('p','',info.hint||'Watch the shared screen for updates.'));
    root.append(top);
    if(info.phase==='lobby'||info.phase==='final'){
      if(info.phase==='final'&&info.result){
        const r=box('div','flag-result');
        for(const [n,v] of [['Season score',info.result.score],['Your best broadcast',info.result.best??'–']]){
          const c=box('div');c.append(box('span','',n),box('strong','',String(v)));r.append(c);
        }
        root.append(r);
      }
      const lobby=info.phase==='lobby';
      if(info.anchorNext)root.append(box('div','flag-anchor-next','🎙 '+info.anchorNext));
      root.append(box('div','flag-message',lobby?'Everyone on the couch ready? Anyone can start.':'The results are on the shared screen. Go again?'));
      const g=grid(root);g.classList.add('flag-single');
      action(g,lobby?'ROLL THE OPENING TITLES':'REMATCH',lobby?'start':'rematch',undefined,lobby?'Starts the game on the TV for everyone':'Same crew, new game',false,true);
      return;
    }
    airView();
  }
  update(null);
  return {update};
}
