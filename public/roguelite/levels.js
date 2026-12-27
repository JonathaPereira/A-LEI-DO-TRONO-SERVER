(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AbyssLevels=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const surface=(p,x)=>p.y+(p.y2===undefined?0:(p.y2-p.y)*Math.max(0,Math.min(1,(x-p.x)/p.w)));
  const WEAPON_VARIANTS={
    ash_blade:{weapon:'blade',chapter:5,name:'Lâmina de guarda',damage:.85,windupGuard:.20,description:'Dano básico −15%. Durante a preparação do corte, recebe 20% menos dano.'},
    echo_bow:{weapon:'bow',chapter:10,name:'Arco do eco',damage:.65,cooldown:.48,angles:[-.075,.075],description:'Duas flechas em leque. Cada uma causa 65% do dano base; a recarga sobe para 0,48 s.'},
    rift_hammer:{weapon:'hammer',chapter:15,name:'Martelo de ruptura',damage:1.80,pierceGuard:true,description:'Golpe básico de 180% em área atravessa a guarda dos escudeiros. A versão ancestral causa 215%.'},
    frost_staff:{weapon:'staff',chapter:20,name:'Cajado das geadas',damage:.75,slowOnHit:true,description:'Orbes básicos aplicam gelo por 2 s. Dano básico de 75%; o Cajado das Marés causa 95%.'}
  };
  const RUNES={
    frost:{chapter:20,name:'Runa das Geleiras',effect:'O especial neutro aplica gelo.'},
    fire:{chapter:25,name:'Runa do Alvorecer',effect:'O especial neutro causa queimadura.'}
  };
  const TERRAIN={normal:{name:'Pedra firme',color:'#9ead94'},mud:{name:'Lama · movimento reduzido',color:'#947953'},water:{name:'Água rasa · passos pesados',color:'#7acbdb'},ice:{name:'Gelo · menor aderência',color:'#b0e9fa'},wind:{name:'Vento · corrente horizontal',color:'#d9d7e4'},lava:{name:'Brasa · causa queimadura',color:'#ff9f67'},spring:{name:'Raízes elásticas · pulo ampliado',color:'#a9e58d'},conveyor:{name:'Esteira · transporte lateral',color:'#dfb27b'}};
  // Each chapter has its own authored elevation profile and landmark sequence.
  // Entries are [length, end elevation, landmark, terrain, optional route kind].
  const CHAPTERS=[
    {name:'O caminho das lanternas',biome:0,weather:'mist',sections:[[840,558,'Primeiras cinzas'],[780,860,'Riacho das lanternas','water'],[1000,860,'Bosque das raízes','spring','canopy'],[750,365,'Subida dos corvos'],[1100,365,'Passarelas da copa','wind','bridge'],[850,1040,'Fenda do guardião'],[1200,1040,'Lago subterrâneo','water','lift'],[920,680,'Escarpa verde'],[980,680,'Jardim de lama','mud'],[800,340,'Farol da floresta'],[780,340,'Círculo do viajante']]},
    {name:'Pântano das vozes',biome:0,weather:'rain',sections:[[780,558,'Margem silenciosa'],[750,970,'Trilha inundada','water'],[1250,970,'Pântano dos ecos','mud','islands'],[750,570,'Raízes retorcidas','spring'],[880,570,'Ponte das vozes','wind','bridge'],[700,820,'Canal do esquecimento','water'],[1100,820,'Ilhas dos fungos','mud','islands'],[900,360,'Rochedo das bruxas'],[1000,360,'Jardim suspenso','spring','canopy'],[820,730,'Descida da névoa'],[900,730,'Altar dos afogados']]},
    {name:'As cavernas vivas',biome:0,weather:'spores',background:'cave',sections:[[850,650,'Boca da caverna'],[1100,1160,'Descida dos ossos'],[1300,1160,'Cristais do fundo','water','lift'],[1000,930,'Galerias dos fungos','mud'],[900,530,'Poço das raízes','spring','lift'],[1200,530,'Galeria de âmbar','wind','bridge'],[1100,1030,'Abismo das esporas'],[1200,1030,'Cemitério submerso','water','islands'],[1100,620,'Escadaria viva'],[1000,620,'Coração mineral','spring']]},
    {name:'Penhascos da lua',biome:0,weather:'wind',sections:[[950,558,'Vigília dos corvos'],[850,240,'Escarpa lunar','wind'],[1350,240,'Pontes de corda','wind','bridge'],[950,920,'Cascata prateada','water'],[1300,920,'Bacia das sombras','mud','lift'],[850,410,'Paredão dos ventos','spring'],[1000,410,'Terraços da lua','wind','canopy'],[850,710,'Vale das sentinelas'],[1100,710,'A última clareira','spring'],[850,315,'Portão do guardião'],[800,315,'Véu de raízes']]},
    {name:'Santuário de raízes',biome:0,boss:true,weather:'spores'},
    {name:'O aqueduto partido',biome:1,weather:'rain',sections:[[900,640,'Portão do eclipse'],[1000,960,'Reservatório antigo','water'],[1200,960,'Arcos submersos','water','islands'],[850,510,'Escadaria dos reis'],[1600,510,'Aqueduto suspenso','wind','bridge'],[1100,780,'Claustro abandonado'],[1300,780,'Canais de mármore','water'],[1050,320,'Torre de observação','wind','lift'],[1200,320,'Jardim das estátuas'],[950,620,'Passagem das catacumbas'],[900,620,'Praça do relógio']]},
    {name:'Cripta do inverno',biome:1,weather:'snow',background:'winter',sections:[[1000,558,'Umbral gelado','ice'],[1050,1120,'Escada dos mortos'],[1600,1120,'Rio congelado','ice','islands'],[900,720,'Degraus de alabastro'],[1250,720,'Salão dos espelhos','ice'],[1100,290,'Torre congelada','wind','lift'],[1300,290,'Varanda das estrelas','ice','bridge'],[1000,900,'Sepulcro dos reis'],[1400,900,'Jardim de cristal','ice'],[1100,460,'Saída da cripta']]},
    {name:'Biblioteca suspensa',cacheId:'eclipse-cache',cacheName:'Relicário do eclipse',cacheHp:45,cacheHeal:.1,cacheRerolls:1,cacheScore:50,biome:1,weather:'eclipse',sections:[[950,690,'Arquivo dos perdidos'],[1100,400,'Escada dos escribas'],[1450,400,'Galerias abertas','wind','bridge'],[1000,850,'Pátio das páginas'],[1350,850,'Biblioteca inferior','conveyor','lift'],[950,260,'Torre dos astrólogos'],[1500,260,'Passarela do saber','wind','bridge'],[1000,670,'Observatório partido'],[1300,670,'Arquivo das constelações','conveyor'],[1000,1010,'Salão das profecias'],[1400,1010,'O livro sem fim','ice']]},
    {name:'Jardins do eclipse',biome:1,weather:'eclipse',sections:[[1000,558,'Pátio dos relógios'],[1200,920,'Vale das estátuas','water'],[1500,920,'Jardim de prata','ice','islands'],[1150,365,'Terraço dos videntes'],[1550,365,'Pontes do ocaso','wind','bridge'],[1100,750,'Espelhos esquecidos'],[1450,750,'Labirinto das sombras','conveyor','lift'],[950,280,'Torre do eclipse','wind'],[1250,280,'Escadaria celeste','ice'],[1000,650,'Caminho da sentinela'],[1000,650,'O trono espera']]},
    {name:'Trono do eclipse',biome:1,boss:true,weather:'eclipse'},
    {name:'Minas de obsidiana',biome:2,weather:'embers',background:'cave',sections:[[1050,620,'Portal das minas'],[1400,1130,'Poço dos mineiros'],[1700,1130,'Esteiras de carvão','conveyor','lift'],[1050,770,'Galeria da escória'],[1200,770,'Lago de brasa','lava','islands'],[1200,340,'Elevador de minério','conveyor','lift'],[1350,340,'Ponte de obsidiana','wind','bridge'],[1150,1000,'A falha ardente'],[1550,1000,'Veios de cobre','lava','islands'],[1200,550,'Boca da fornalha']]},
    {name:'Fundição das correntes',biome:2,weather:'smoke',sections:[[1150,650,'Pátio das correntes'],[1250,950,'Caldeira inferior','lava','islands'],[1550,950,'Oficina dos colossos','conveyor','lift'],[1100,420,'Escada de ferro'],[1750,420,'Passarela dos guindastes','wind','bridge'],[1250,790,'Forno abandonado','lava','islands'],[1500,790,'Linha de fundição','conveyor'],[1050,280,'Torre das correntes'],[1600,280,'Corridor de pressão','wind'],[1200,670,'Martelo da forja'],[1000,670,'Vigília de ferro']]},
    {name:'O rio de fogo',biome:2,weather:'embers',sections:[[1050,558,'Margem carbonizada'],[1300,990,'Cascata de escória','lava','islands'],[1950,990,'Ilhas incandescentes','lava','islands'],[1200,650,'Penhasco de basalto'],[1550,650,'Ponte das cinzas','wind','bridge'],[1150,270,'Escarpa fumegante'],[1750,270,'Caminho das brasas','lava','islands'],[1200,870,'Vale dos condenados'],[1600,870,'Corrente de fogo','conveyor','lift'],[1350,390,'A última subida'],[1100,390,'Portão de carvão']]},
    {name:'A cidadela em chamas',biome:2,weather:'storm',sections:[[1100,700,'Muralhas queimadas'],[1300,390,'Escada do cerco'],[1800,390,'Bastião dos martelos','conveyor','bridge'],[1200,1000,'O fosso de cinzas','lava','islands'],[1800,1000,'Cidade inferior','lava','lift'],[1300,650,'Ruínas dos soldados'],[1750,650,'Praça dos brasões','conveyor'],[1100,260,'Torre do rei','wind'],[1700,260,'Passarela da coroa','wind','bridge'],[1200,780,'Portões da forja'],[1450,780,'A promessa final','lava','islands'],[1000,500,'Antes da última chama']]},
    {name:'Coração da forja',biome:2,boss:true,weather:'embers'},
    {name:'As cinzas sob o gelo',gateGuards:[9,26,43],deck:'crawler spider caster bat wisp bulwark'.split(' '),biome:3,weather:'snow',background:'glacier',sections:[[1260,655,'Portal sem brasa'],[1550,1090,'Descida dos mineiros','ice'],[1660,1090,'Rio represado','water','islands'],[1510,590,'Escarpa da geada','ice','lift'],[1950,590,'Lajes do degelo','ice'],[1780,725,'Arco do silêncio']]},
    {name:'O poço das camadas',deck:'bat archer brute bat stalker spider'.split(' '),biome:3,weather:'snow',background:'glacier',sections:[[1450,590,'Chão de agulhas','ice'],[1640,1110,'Rampa das cordas'],[1800,1110,'Poço antigo','water','islands'],[1530,1110,'Galeria sem vento'],[1670,695,'Escada do poço','ice','lift'],[1820,780,'Limiar dos peregrinos']]},
    {name:'O espelho sem céu',cacheName:'Urna do degelo',deck:'wisp caster wisp bulwark crawler spider'.split(' '),biome:3,weather:'snow',background:'glacier',sections:[[1730,730,'Cristais opacos','ice'],[1720,1030,'Margem vazia'],[1920,1030,'O espelho','ice','islands'],[1670,510,'Trilha do reflexo','wind','lift'],[1460,510,'Pontes rachadas','ice','bridge'],[1590,665,'Saída do reflexo']]},
    {name:'A travessia branca',deck:'stalker bat archer spider wisp hellhound'.split(' '),biome:3,weather:'wind',background:'glacier',sections:[[1410,620,'Marco da neve'],[1510,280,'Subida da encosta','ice','lift'],[2050,280,'Ponte branca','wind','bridge'],[1550,940,'Refúgio enterrado'],[1560,940,'Água sob a neve','water','islands'],[1780,760,'Capela sem chama','ice']]},
    {name:'A garganta do silêncio',biome:3,boss:true,weather:'snow',background:'glacier',perches:[[260,560,280],[820,425,250],[1310,550,280],[1830,435,250],[2350,560,280]],arenaTerrain:'ice'},
    {name:'Os portões sem sombra',deck:'bulwark crawler archer brute caster stalker'.split(' '),biome:4,weather:'wind',background:'bastion',sections:[[1500,730,'Primeira muralha'],[1440,450,'Subida do portão','wind','lift'],[1690,450,'Janela dos arautos','wind','bridge'],[1630,920,'Pátio dos mensageiros'],[1900,920,'Canal das primeiras luzes','water','islands'],[1570,620,'Porta sem sombra']]},
    {name:'As torres que cantam',shrineName:'Sino da vigília',shrineRoute:'Ponte da vigília',deck:'archer bat wisp archer spider crawler'.split(' '),biome:4,weather:'storm',background:'bastion',sections:[[1590,575,'Entrada das torres','wind'],[1660,950,'Caminho das cordas'],[1610,950,'Casa dos sinos'],[1700,490,'Escada dos sinos','wind','lift'],[1750,490,'Pontes da harmonia','wind','bridge'],[1610,745,'Passagem dos vigias']]},
    {name:'A calha do primeiro sol',deck:'hellhound caster hellhound brute spider bulwark'.split(' '),biome:4,weather:'embers',background:'bastion',sections:[[1440,680,'Pórtico da calha'],[1680,1070,'Rampa quente','lava','islands'],[1640,1070,'Forno vazio','conveyor'],[1820,555,'Passagem dos contrapesos','conveyor','lift'],[1770,555,'Calha aberta','wind','bridge'],[1610,700,'Lado iluminado']]},
    {name:'A muralha do amanhecer',deck:'bulwark archer stalker brute wisp hellhound caster'.split(' '),biome:4,weather:'storm',background:'bastion',sections:[[1580,760,'Cais dos vigias'],[1730,1050,'Galeria de manivelas'],[1760,1050,'Sob a muralha','conveyor'],[1440,590,'Passos do arauto','wind','lift'],[1960,590,'Último contraforte','wind','bridge'],[1570,720,'Vestíbulo do sol']]},
    {name:'O sol sob a pedra',conductorName:'Condutor do alvorecer',biome:4,boss:true,weather:'storm',background:'bastion',perches:[[320,585,240],[680,410,280],[1300,500,320],[1940,410,260],[2400,585,260]]}
  ];
  function create({mode='adventure',boss=false,stage=0,biome=0,rng=()=>.5}){
    const platforms=[],zones=[],shrines=[],relics=[],decor=[],tunnels=[],breakables=[],passages=[],puzzles=[];let uid=0;
    const add=(x,y,w,options={})=>{const p={id:++uid,x,y,w,h:24,oneWay:true,material:biome,effect:'normal',...options};platforms.push(p);return p;};
    const chapter=mode==='adventure'?CHAPTERS[Math.min(stage,CHAPTERS.length-1)]:null;
    let width,height=1680,spawn={x:110,y:558},checkpoint;
    if(mode==='horde'){
      width=2400;height=1340;const variation=stage%7;
      const profiles=[[[2400,770]],[[550,770],[460,980],[380,980],[470,770],[540,770]],[[2400,770]],[[650,770],[430,990],[520,990],[450,770],[350,770]],[[600,760],[420,1050],[480,1050],[430,680],[470,680]],[[700,900],[500,700],[500,700],[700,900]],[[2400,840]]];
      let gx=0,gy=profiles[variation][0][1];
      for(const [w,endY] of profiles[variation]){const effect=variation===2?'ice':variation===4?'water':variation===5?'conveyor':variation===6?'wind':'normal';add(gx,gy,w,{ground:true,oneWay:false,y2:endY,h:340,effect});zones.push({x:gx,w,name:['Círculo aberto','Ravina das sombras','Lago congelado','Galeria subterrânea','Cisterna dos condenados','Fundição móvel','Pontes dos ventos'][variation],effect});gx+=w;gy=endY;}
      const heights=variation===2?[610,430,540,360,600]:variation===3?[600,690,630,630,600]:[630,490,360,490,630];
      for(let i=0;i<5;i++)add(140+i*455,heights[i],300,{kind:i%2?'rock':'bridge',effect:variation===2?'ice':variation===5?'conveyor':'normal'});
      add(740,630,160,{moving:true,baseY:630,amplitude:100,speed:.8,phase:0});add(1450,630,160,{moving:true,baseY:630,amplitude:100,speed:.8,phase:Math.PI});
      if(variation===3||variation===4){const low=platforms.find(p=>p.oneWay===false&&p.y>=980&&p.y===p.y2);if(low)tunnels.push({x:low.x+40,w:low.w-80,floorId:low.id,clearance:260,kind:variation===3?'crypt':'drain'});}
      const center=platforms.find(p=>p.oneWay===false&&1200>=p.x&&1200<=p.x+p.w);checkpoint={x:1200,y:surface(center,1200)};spawn={x:1160,y:surface(center,1160)};
      decor.push({x:340,y:surface(platforms[0],340),type:'torch'},{x:2070,y:surface(platforms.filter(p=>p.oneWay===false).at(-1),2070),type:'torch'});
      // Tactical horde arena ritual: ignite both ancient braziers during combat to unleash a storm blast!
      const leftPlat=platforms.find(p=>p.oneWay&&p.x<500),rightPlat=platforms.find(p=>p.oneWay&&p.x>1700);
      if(leftPlat&&rightPlat){
        puzzles.push({
          id:'horde-ritual',kind:'conduits',name:'Ritual da Arena',reward:'arenaBlast',timerMax:28,timer:0,solved:false,repeatable:true,cooldown:0,
          nodes:[
            {id:'hr-1',x:leftPlat.x+leftPlat.w*.5,y:leftPlat.y,lit:false,label:'Pilar Oeste'},
            {id:'hr-2',x:rightPlat.x+rightPlat.w*.5,y:rightPlat.y,lit:false,label:'Pilar Leste'}
          ]
        });
      }
    }else if(boss||chapter.boss){
      width=2900;height=1160;add(0,760,width,{ground:true,oneWay:false,h:400,effect:chapter.arenaTerrain||'normal'});
      const perches=chapter.perches||(biome===0?[[250,590,330],[930,430,260],[1690,430,260],[2330,590,330]]:biome===1?[[200,580,260],[620,390,280],[1230,540,340],[1980,390,280],[2440,580,260]]:[[230,560,300],[780,440,220],[1860,440,220],[2370,560,300]]);
      perches.forEach(([x,y,w])=>add(x,y,w,{kind:biome===2?'bridge':'rock',effect:biome===1?'ice':'normal'}));
      spawn={x:110,y:760};checkpoint={x:width-160,y:760};zones.push({x:0,w:width,name:chapter.name});decor.push({x:600,y:760,type:'torch'},{x:width-600,y:760,type:'torch'});
    }else{
      let x=0,y=chapter.sections[0][1];spawn={x:110,y};
      chapter.sections.forEach(([length,endY,name,effect='normal',route],i)=>{
        // Seed only alters secondary routes; the landmark topology stays unique.
        const bridge=route==='bridge',p=add(x,y,length,{ground:!bridge,oneWay:false,y2:endY,h:bridge?90:420,kind:bridge?'bridge':'rock',effect});zones.push({x,w:length,y,y2:endY,name,effect,background:effect==='ice'&&biome<3?'winter':chapter.background||['forestHD','ruins','forge'][biome]});
        const at=offset=>surface(p,x+offset);
        if(stage%5===1&&i===Math.floor(chapter.sections.length/2)){
          const sx=x+length*.78,sy=surface(p,sx);
          const y=effect==='lava'?add(sx-120,sy-95,260,{kind:'rock'}).y:sy;
          shrines.push({id:'shrine-'+i,x:sx,y,used:false,name:chapter.shrineName||'Santuário',rerolls:chapter.shrineName?1:0});
        }
        if(route==='islands'||effect==='lava'){
          for(let j=40;j<length-100;j+=225){const py=at(j+95)-95;add(x+j,py,190,{kind:'rock'});}relics.push({x:x+length*.5,y:at(length*.5)-150,taken:false});
        }else if(route||i%3===2){
          const middle=x+length*.46,base=surface(p,middle),shift=Math.floor(rng()*65);add(middle-150,base-145,280,{kind:route==='bridge'?'bridge':'rock'});add(middle+145+shift,base-270,250,{effect:effect==='ice'?'ice':'normal'});relics.push({x:middle+260+shift,y:base-310,taken:false});
          if(route==='lift'||route==='canopy')add(x+70,base-80,150,{moving:true,baseY:base-80,amplitude:125,speed:.7,phase:i});
        }
        if(endY<y-300){for(let j=180;j<length-180;j+=200)add(x+j,at(j)-120,145,{kind:'step'});}
        decor.push({x:x+100,y:at(100),type:i%2?'torch':'pillar'});x+=length;y=endY;
      });width=x;checkpoint={x:width-160,y};
      const candidates=platforms.filter(p=>p.oneWay===false&&p.y===p.y2&&p.y>=750&&p.w>700&&p.kind!=='bridge').sort((a,b)=>b.y-a.y);
      if(candidates.length){const floor=candidates[0];tunnels.push({x:floor.x+70,w:floor.w-140,floorId:floor.id,clearance:biome===2?250:275,kind:biome===0?'roots':biome===1?'crypt':'mine'});}
      // Scarce optional rewards: one shrine per region, at most one relic in alternating chapters.
      const keep=stage%2===1?relics[Math.floor(relics.length*.65)]:null;relics.splice(0,relics.length,...(keep?[keep]:[]));
      const surfaceAt=px=>{const p=platforms.find(q=>q.oneWay===false&&!q.ceiling&&!q.underground&&px>=q.x&&px<=q.x+q.w);return p?surface(p,px):558;};
      // Surface Puzzle 1: Elemental Braziers or Ancient Conduits early in the expedition (never just walking straight!)
      const p1x=Math.round(Math.min(width-900,Math.max(920,width*.22)));
      const p1Kind=stage%2===0?'braziers':'conduits';
      puzzles.push({
        id:'surface-puzzle-1',
        kind:p1Kind,
        name:p1Kind==='braziers'?'Braseiros das Cinzas':'Pilares da Tempestade',
        reward:'vault',
        timerMax:24,
        timer:0,
        solved:false,
        nodes:[
          {id:'sp1-1',x:p1x-180,y:surfaceAt(p1x-180),lit:false,label:p1Kind==='braziers'?'Braseiro I':'Pilar I'},
          {id:'sp1-2',x:p1x+40,y:surfaceAt(p1x+40),lit:false,label:p1Kind==='braziers'?'Braseiro II':'Pilar II'},
          {id:'sp1-3',x:p1x+260,y:surfaceAt(p1x+260),lit:false,label:p1Kind==='braziers'?'Braseiro III':'Pilar III'}
        ],
        vault:{x:p1x+360,y:surfaceAt(p1x+360),opened:false,label:'Cofre Rúnico'}
      });
      // Dedicated Underground Chamber (Crypt / Mine / Cavern) accessible via surface descent shaft & exit ascent!
      const ugStart=Math.round(Math.max(1500,width*.36)),ugWidth=1380,ugFloorY=1500,ugCeilY=1230;
      const entryX=ugStart+90,exitSurfX=Math.min(width-580,ugStart+ugWidth-60);
      add(ugStart,ugFloorY,ugWidth,{ground:true,oneWay:false,h:180,kind:'rock',underground:true,effect:biome===2?'lava':biome===3?'ice':'normal'});
      add(ugStart,ugCeilY-90,ugWidth,{oneWay:false,ceiling:true,h:90,kind:'ceiling',underground:true});
      // Underground platforms & puzzle vault
      add(ugStart+330,ugFloorY-115,240,{kind:'bridge',underground:true});
      add(ugStart+760,ugFloorY-140,260,{kind:'rock',underground:true});
      zones.push({x:ugStart,w:ugWidth,y:ugFloorY,y2:ugFloorY,underground:true,tunnel:true,name:['Cripta das Raízes','Catacumba do Eclipse','Galeria de Magma','Gruta Submersa','Cofre do Alvorecer'][biome],background:biome===2?'cave':'tunnelHD'});
      for(let tx=ugStart+110;tx<ugStart+ugWidth-80;tx+=240)decor.push({x:tx,y:ugFloorY,type:'torch',underground:true});
      decor.push({x:ugStart+450,y:ugFloorY,type:'pillar',underground:true},{x:ugStart+920,y:ugFloorY,type:'pillar',underground:true});
      passages.push(
        {id:'ug-entry',kind:'down',x:entryX,y:surfaceAt(entryX),targetX:ugStart+120,targetY:ugFloorY,label:'Descer ao Subterrâneo'},
        {id:'ug-exit',kind:'up',x:ugStart+ugWidth-120,y:ugFloorY,targetX:exitSurfX,targetY:surfaceAt(exitSurfX),label:'Subir à Superfície',underground:true}
      );
      // Underground Lever + Sealed Stone Gate & Relic Vault
      const gateX=ugStart+980;
      const leverPuzzle={
        id:'ug-lever-puzzle',
        kind:'lever',
        name:'Mecanismo da Cripta',
        reward:'undergroundVault',
        timerMax:0,
        timer:0,
        solved:false,
        underground:true,
        nodes:[
          {id:'ug-l1',x:ugStart+440,y:ugFloorY-115,lit:false,label:'Alavanca Antiga'},
          {id:'ug-l2',x:ugStart+840,y:ugFloorY-140,lit:false,label:'Placa de Pressão'}
        ],
        gate:{x:gateX,y:ugFloorY-185,w:32,h:185,open:0},
        vault:{x:ugStart+1140,y:ugFloorY,opened:false,label:'Tesouro Subterrâneo'}
      };
      puzzles.push(leverPuzzle);
      // Surface Puzzle 2 (late-chapter resonant gate / shortcut)
      const p2x=Math.round(Math.min(width-520,Math.max(ugStart+1600,width*.74)));
      if(p2x<width-360&&p2x>entryX+450){
        const p2Kind=stage%2===0?'conduits':'braziers';
        puzzles.push({
          id:'surface-puzzle-2',
          kind:p2Kind,
          name:p2Kind==='braziers'?'Altar de Ignição':'Circuito Arcano',
          reward:'vault',
          timerMax:22,
          timer:0,
          solved:false,
          nodes:[
            {id:'sp2-1',x:p2x-160,y:surfaceAt(p2x-160),lit:false,label:'Selo I'},
            {id:'sp2-2',x:p2x+60,y:surfaceAt(p2x+60),lit:false,label:'Selo II'},
            {id:'sp2-3',x:p2x+220,y:surfaceAt(p2x+220),lit:false,label:'Selo III'}
          ],
          vault:{x:p2x+310,y:surfaceAt(p2x+310),opened:false,label:'Relicário Selado'}
        });
      }
    }
    for(const tunnel of tunnels){
      const floor=platforms.find(p=>p.id===tunnel.floorId),bottom=surface(floor,tunnel.x)-tunnel.clearance,bottom2=surface(floor,tunnel.x+tunnel.w)-tunnel.clearance;
      tunnel.y=bottom;tunnel.y2=bottom2;tunnel.ceilingId=++uid;
      // Remove optional platforms inside the rock; reposition rare rewards on a reachable lower shelf.
      for(let i=platforms.length-1;i>=0;i--){const p=platforms[i],cx=p.x+p.w/2;if(p.oneWay&&!p.underground&&cx>tunnel.x&&cx<tunnel.x+tunnel.w&&p.y<bottom+90)platforms.splice(i,1);}
      for(const relic of relics)if(relic.x>tunnel.x&&relic.x<tunnel.x+tunnel.w&&relic.y<bottom+80){relic.y=bottom+110;add(relic.x-100,relic.y+40,220,{kind:'rock'});}
      platforms.push({id:tunnel.ceilingId,x:tunnel.x,y:bottom-110,y2:bottom2-110,w:tunnel.w,h:110,oneWay:false,ceiling:true,material:biome,effect:'normal',kind:'ceiling'});
      for(let tx=tunnel.x+50;tx<tunnel.x+tunnel.w;tx+=220)decor.push({x:tx,y:surface(floor,tx),type:'torch'});
      for(const z of zones)if(!z.underground&&z.x<tunnel.x+tunnel.w&&z.x+z.w>tunnel.x){z.background='tunnelHD';z.tunnel=true;}
    }
    if(mode==='adventure'&&chapter?.shrineRoute&&shrines.length){
      const bell=shrines[0];bell.opensRoute=chapter.shrineRoute;
      // Route availability derives from the same consumed shrine recorded in checkpoints.
      const afterBell=object=>Object.defineProperty(object,'disabled',{enumerable:true,get:()=>!bell.used});
      afterBell(add(bell.x+220,bell.y-125,260,{kind:'bridge'}));
      afterBell(add(bell.x+410,bell.y-240,240,{kind:'bridge'}));
      relics.push(afterBell({x:bell.x+530,y:bell.y-285,taken:false}));
    }
    if(mode==='adventure'&&chapter?.cacheName){
      const shelf=platforms.find(p=>p.oneWay&&!p.moving&&!p.ceiling&&!p.underground);
      if(shelf){const x=shelf.x+shelf.w/2;breakables.push({id:chapter.cacheId||'thaw-urn',name:chapter.cacheName,x:x-28,y:surface(shelf,x)-94,w:56,h:94,platformId:shelf.id,hp:chapter.cacheHp||40,maxHp:chapter.cacheHp||40,healRatio:chapter.cacheHeal??.12,rerolls:chapter.cacheRerolls??1,score:chapter.cacheScore??40,broken:false});}
    }
    if(mode==='adventure'&&chapter?.conductorName){
      const shelf=platforms.find(p=>p.oneWay&&!p.moving&&!p.ceiling&&!p.underground);
      if(shelf){const x=shelf.x+shelf.w/2;breakables.push({id:'dawn-conductor',kind:'conductor',name:chapter.conductorName,x:x-28,y:surface(shelf,x)-130,w:56,h:130,platformId:shelf.id,hp:70,maxHp:70,healRatio:0,rerolls:0,score:0,broken:false});}
    }
    const groundAt=x=>{const p=platforms.find(p=>p.oneWay===false&&!p.ceiling&&!p.underground&&x>=p.x&&x<=p.x+p.w);return p?surface(p,x):null;};
    const hordeWeathers=['mist','eclipse','embers','snow','storm'];
    const hordeBackgrounds=['forestHD','ruins','forge','glacier','bastion'];
    return {width,height,platforms,zones,shrines,relics,decor,tunnels,breakables,passages,puzzles,spawn,checkpoint,groundAt,chapter:chapter?.name,weather:chapter?.weather||hordeWeathers[biome%hordeWeathers.length],background:chapter?.background||hordeBackgrounds[biome%hordeBackgrounds.length]};
  }
  const WAVE_RULES=[
    {id:'balanced',name:'Marcha das sombras',description:'Clavas, garras e campeões avançam por todos os níveis.',hp:1,speed:1},
    {id:'swarm',name:'Enxame noturno',description:'Morcegos e aranhas mergulham em alta velocidade.',hp:.88,speed:1.18},
    {id:'elite',name:'Corte dos condenados',description:'Campeões com afixos elementais lideram a ofensiva.',hp:1.14,speed:1.02},
    {id:'arcane',name:'Cerco arcano',description:'Feiticeiros e espectros bombardeiam das plataformas.',hp:.98,speed:1.04},
    {id:'storm',name:'Eclipse instável',description:'Colunas elétricas avisadas no chão; ventos cortantes.',hp:1.04,speed:1.08},
    {id:'bloodhunt',name:'Caçada de sangue',description:'Inimigos mais velozes e agressivos; +40% de pontos na onda.',hp:1.06,speed:1.2,scoreBonus:1.4},
    {id:'cataclysm',name:'Cataclismo das cinzas',description:'Descargas elementais caem na arena enquanto elites avançam.',hp:1.1,speed:1.08}
  ];
  return {create,surface,WAVE_RULES,CHAPTERS,TERRAIN,RUNES,WEAPON_VARIANTS};
});
