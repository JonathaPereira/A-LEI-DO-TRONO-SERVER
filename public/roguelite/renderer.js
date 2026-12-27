/* High resolution painter. Gameplay coordinates and collisions remain in core.js. */
(function(root){
  'use strict';
  const {W,H,FLOOR,REGIONS,AFFIXES,clamp,Rig}=root.Abyss;
  class Renderer {
    constructor(canvas){
      this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.time=0;this.quality='high';this.assets={};this.failed=[];this.patterns={};this.bgKey=null;this.bgFrom=null;this.bgChanged=0;this.backgroundBitmaps=new Map();
      for(const [key,path]of Object.entries({glacier:'assets/renascimento/glacier.webp',bastion:'assets/renascimento/bastion.webp',forest:'assets/v3/forest.webp',ruins:'assets/v3/ruins.webp',forge:'assets/v3/forge.webp',hero:'assets/hero.webp',creatures:'assets/creatures.webp',motion:'assets/v3/hero_motion.webp',combat:'assets/v3/hero_combat.webp',heroBlade:'assets/v4/hero_blade.webp',heroHammer:'assets/v4/hero_hammer.webp',heroBow:'assets/v4/hero_bow.webp',heroStaff:'assets/v4/hero_staff.webp',bladeCombos:'assets/v4/blade_combos.webp',mobMotion:'assets/v4/mob_motion.webp',bossRoot:'assets/v4/boss_root.webp',bossEclipse:'assets/v4/boss_eclipse.webp',bossForge:'assets/v4/boss_forge.webp',casterMotion:'assets/v4/caster_motion.webp',cave:'assets/v4/cave.webp',winter:'assets/v4/winter.webp',forestHD:'assets/v5/forest_bg.webp',tunnelHD:'assets/v5/tunnel_bg.webp',bladeSpecial:'assets/v5/blade_special.webp',bowActions:'assets/v5/bow_actions.webp',staffActions:'assets/v5/staff_actions.webp',newMobs:'assets/v5/mobs_new.webp',wispMotion:'assets/v5/wisp_motion.webp',material0:'assets/v5/material-0.webp',material1:'assets/v5/material-1.webp',material2:'assets/v5/material-2.webp',material3:'assets/v5/material-3.webp',material4:'assets/v5/material-4.webp',material5:'assets/v5/material-5.webp',material6:'assets/v5/material-6.webp',material7:'assets/v5/material-7.webp'})){
        const image=new Image();image.onload=()=>{this.assets[key]=image;};image.onerror=()=>this.failed.push(key);image.src=path;
      }
      this.setQuality('high');
    }
    setQuality(quality){this.quality=quality;const scale=quality==='ultra'?2:quality==='high'?1.5:1;this.scale=scale;this.canvas.width=W*scale;this.canvas.height=H*scale;this.ctx.imageSmoothingEnabled=true;this.ctx.imageSmoothingQuality='high';this.backgroundBitmaps.clear();}
    ellipse(x,y,rx,ry,color){const c=this.ctx;c.fillStyle=color;c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);c.fill();}
    glow(x,y,r,color,power=.5){const alpha=this.quality==='low'?power*.78:power;if(alpha<=.01)return;const c=this.ctx,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');c.save();c.globalAlpha=alpha;c.globalCompositeOperation='screen';c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore();}
    background(biome,camera,cameraY=0,stage=0,key=null){
      const c=this.ctx,image=this.assets[key]||this.assets[['forest','ruins','forge','glacier','bastion'][biome]],r=REGIONS[biome];
      const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,r.sky[0]);g.addColorStop(1,r.sky[1]);c.fillStyle=g;c.fillRect(0,0,W,H);
      const desired=key||['forestHD','ruins','forge','glacier','bastion'][biome];
      if(desired!==this.bgKey){this.bgFrom=this.bgKey;this.bgKey=desired;this.bgChanged=this.time;}
      const paint=(asset,alpha)=>{
        const img=this.assets[asset]||image;
        if(!img)return;
        const h=H*1.28,w=Math.max(W+300,h*img.width/img.height);
        let bitmap=this.backgroundBitmaps.get(img);
        if(!bitmap){
          bitmap=document.createElement('canvas');
          bitmap.width=Math.ceil(w*this.scale);bitmap.height=Math.ceil(h*this.scale);
          const painter=bitmap.getContext('2d');
          painter.imageSmoothingQuality='high';
          painter.drawImage(img,0,0,bitmap.width,bitmap.height);
          if(this.backgroundBitmaps.size>=2)this.backgroundBitmaps.delete(this.backgroundBitmaps.keys().next().value);
          this.backgroundBitmaps.set(img,bitmap);
        }
        const pan=clamp(camera/Math.max(W,this.worldWidth-W),0,1)*(w-W),y=-70-clamp(cameraY,0,1000)*.025;
        const pixel=value=>Math.round(value*this.scale)/this.scale;
        c.save();c.globalAlpha=alpha;
        c.drawImage(bitmap,pixel(-pan),pixel(y),bitmap.width/this.scale,bitmap.height/this.scale);
        c.restore();
      };
      const fade=clamp((this.time-this.bgChanged)/.8,0,1);if(this.bgFrom&&fade<1)paint(this.bgFrom,1);paint(desired,this.bgFrom?fade:1);
      if(biome>=3){c.save();c.globalAlpha=.18;c.fillStyle=g;c.fillRect(0,0,W,H);c.restore();}
      // Biome-specific atmospheric sky signatures (rendered in all quality tiers)
      if(biome===1){
        const mx=W*.76-camera*.025,my=112;
        this.glow(mx,my,155,'#b892f0',.34);
        c.save();c.fillStyle='#140e24';c.beginPath();c.arc(mx,my,36,0,Math.PI*2);c.fill();
        c.strokeStyle='#e3c9ffaa';c.lineWidth=2.5;c.beginPath();c.arc(mx,my,37,0,Math.PI*2);c.stroke();c.restore();
      }else if(biome===2){
        const pulse=.18+Math.sin(this.time*2.6)*.05;
        const lava=c.createLinearGradient(0,H*.62,0,H);lava.addColorStop(0,'transparent');lava.addColorStop(1,`rgba(244,104,42,${pulse})`);
        c.fillStyle=lava;c.fillRect(0,H*.62,W,H*.38);
      }else if(biome===3){
        c.save();c.globalCompositeOperation='screen';
        for(let band=0;band<2;band++){
          const ag=c.createLinearGradient(0,40+band*45,0,220+band*40);
          ag.addColorStop(0,'transparent');ag.addColorStop(.5,band===0?'rgba(102,226,214,0.16)':'rgba(146,192,255,0.13)');ag.addColorStop(1,'transparent');
          c.fillStyle=ag;c.beginPath();c.moveTo(0,180+band*30);
          for(let x=0;x<=W;x+=80){const wy=92+band*38+Math.sin(x*.0045+this.time*.65+band*2.1)*30+Math.cos(x*.009-this.time*.4)*14;c.lineTo(x,wy);}
          c.lineTo(W,250);c.lineTo(0,250);c.closePath();c.fill();
        }
        c.restore();
      }else if(biome===4){
        c.save();c.globalCompositeOperation='screen';c.globalAlpha=.13;c.fillStyle='#ffe2a2';
        for(let i=0;i<4;i++){const sx=W*.42+i*165-camera*.04;c.beginPath();c.moveTo(sx,0);c.lineTo(sx-180,H);c.lineTo(sx-75,H);c.lineTo(sx+55,0);c.closePath();c.fill();}
        c.restore();
      }
      // Drifting mist plumes
      const fogCount=this.quality==='low'?3:4;
      c.save();c.globalCompositeOperation='screen';
      for(let i=0;i<fogCount;i++){const x=(i*363-camera*.2+this.time*7)%(W+500)-100,y=430+Math.sin(i+this.time*.35)*28;const fog=c.createRadialGradient(x,y,10,x,y,250);fog.addColorStop(0,biome===2?'#efad7e16':biome===1?'#b79be814':biome===4?'#ffe4a814':'#c6e4df14');fog.addColorStop(1,'transparent');c.fillStyle=fog;c.fillRect(x-250,y-140,500,260);}
      c.restore();
      // Diagonal sun/moonlight shafts
      if(biome===0||biome===3){
        c.save();c.globalAlpha=biome===0?.07:.055;c.fillStyle=biome===0?'#b7e8d8':'#b9e6fa';
        for(let i=0;i<3;i++){c.beginPath();c.moveTo(640+i*150,0);c.lineTo(1040+i*150,H);c.lineTo(915+i*150,H);c.lineTo(618+i*150,0);c.closePath();c.fill();}
        c.restore();
      }
      // Ambient motes / embers / fireflies
      const count=this.quality==='low'?26:48;
      for(let i=0;i<count;i++){
        const speedX=biome===2?22:biome===3?-16:8,speedY=biome===2?38:biome===3?-22:10;
        const x=((i*173-camera*.22+Math.sin(i+this.time*.5)*64+this.time*speedX)%(W+40)+W+40)%(W+40);
        const y=((i*83-this.time*speedY+10000)%H+H)%H;
        c.save();c.globalAlpha=.26+Math.sin(this.time*2.4+i)*.2;
        this.ellipse(x,y,biome===2?1.2:1.5,biome===2?3.2:1.5,biome===0&&i%3===0?'#e8f7a6':r.accent);
        c.restore();
      }
    }
    foreground(e){
      const c=this.ctx,b=e.biome,shift=e.camera*1.18;
      c.save();c.fillStyle=b===2?'#0c0607b8':b===3?'#081421a8':b===4?'#160e1099':'#060d12b0';
      if(b===0){
        for(let i=0;i<5;i++){const x=((i*380-shift)%(W+420)+W+420)%(W+420)-120;c.beginPath();c.moveTo(x-18,H);c.quadraticCurveTo(x+14,H-64,x+42,H-24);c.quadraticCurveTo(x+70,H-48,x+110,H);c.closePath();c.fill();}
      }else if(b===1){
        for(let i=0;i<4;i++){const x=((i*460-shift)%(W+460)+W+460)%(W+460)-100;c.fillRect(x,H-54,28,54);c.fillRect(x-6,H-60,40,8);}
      }else if(b===2){
        c.strokeStyle='#140a0cc4';c.lineWidth=4;
        for(let i=0;i<4;i++){const x=((i*430-shift*.65)%(W+430)+W+430)%(W+430)-80,sway=Math.sin(this.time*1.4+i)*6;c.beginPath();c.moveTo(x,0);c.quadraticCurveTo(x+sway,55,x+sway*1.4,108+i%2*32);c.stroke();}
      }else if(b===3){
        for(let i=0;i<5;i++){const x=((i*360-shift)%(W+360)+W+360)%(W+360)-80;c.beginPath();c.moveTo(x,H);c.lineTo(x+18,H-56-i%3*14);c.lineTo(x+44,H);c.closePath();c.fill();}
      }else if(b===4){
        for(let i=0;i<4;i++){const x=((i*440-shift*.7)%(W+440)+W+440)%(W+440)-80;c.beginPath();c.moveTo(x,0);c.lineTo(x+26,0);c.lineTo(x+22,68+Math.sin(this.time*2+i)*6);c.lineTo(x+13,52);c.lineTo(x+4,72);c.closePath();c.fill();}
      }
      c.restore();
    }
    material(slot){
      if(this.patterns[slot])return this.patterns[slot];const image=this.assets['material'+slot];if(!image)return null;
      const cv=document.createElement('canvas');cv.width=cv.height=512;const c=cv.getContext('2d');
      for(let y=0;y<2;y++)for(let x=0;x<2;x++){c.save();c.translate(x?512:0,y?512:0);c.scale(x?-1:1,y?-1:1);c.drawImage(image,0,0,256,256);c.restore();}
      return this.patterns[slot]=this.ctx.createPattern(cv,'repeat');
    }
    platforms(e){
      const c=this.ctx;c.save();c.translate(-e.camera,0);
      const stoneSlot=e.biome>=3?1:e.biome,inUg=Boolean(e.environment().underground);
      for(const p of e.platforms){if(p.disabled||Boolean(p.underground)!==inUg)continue;const y2=p.y2??p.y;if(p.x>e.camera+W+80||p.x+p.w<e.camera-80||Math.min(p.y,y2)-e.cameraY>H+120)continue;
        const slot=p.effect==='ice'?4:['water','mud'].includes(p.effect)?6:p.effect==='conveyor'?5:p.kind==='bridge'?(e.biome===0?7:5):p.ceiling?(e.biome===0?3:stoneSlot):stoneSlot;
        const depth=p.ground?Math.max(e.height+200-Math.min(p.y,y2),400):p.ceiling?p.h:p.kind==='bridge'?26:38;
        c.save();c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x+p.w,y2);c.lineTo(p.x+p.w,y2+depth);c.lineTo(p.x,p.y+depth);c.closePath();c.clip();
        c.fillStyle=this.material(slot)||REGIONS[e.biome].stone;c.fillRect(p.x,Math.min(p.y,y2),p.w+1,Math.abs(y2-p.y)+depth);
        const shadeDepth=Math.min(depth,380),slope=(y2-p.y)/p.w,fade=c.createLinearGradient(p.x,p.y,p.x-slope*shadeDepth,p.y+shadeDepth);fade.addColorStop(0,'#0a101122');fade.addColorStop(.18,'#080e1540');fade.addColorStop(1,p.ceiling?'#05081055':'#050910ee');c.fillStyle=fade;c.fillRect(p.x,Math.min(p.y,y2),p.w,Math.abs(y2-p.y)+depth);c.restore();
        c.strokeStyle=p.ceiling?'#69736399':p.effect==='ice'?'#d0eaf5aa':e.biome===0?'#8da67caa':e.biome===2?'#b49b7699':e.biome===4?'#d6b782aa':'#adaab299';c.lineWidth=p.ceiling?3:4;c.beginPath();c.moveTo(p.x,p.y+2);c.lineTo(p.x+p.w,y2+2);c.stroke();
        c.strokeStyle='#070e1599';c.lineWidth=3;c.beginPath();c.moveTo(p.x,p.y+8);c.lineTo(p.x+p.w,y2+8);c.stroke();
        const start=Math.max(p.x,e.camera-20),end=Math.min(p.x+p.w,e.camera+W+20);
        for(let wx=Math.ceil(start/23)*23;wx<end;wx+=23){const hash=Math.abs(Math.sin(wx*12.9898)*43758.54)%1,sy=e.surface(p,wx);c.strokeStyle=p.ceiling?'#26291fd0':slot===0?'#78926899':'#b2ad9544';c.lineWidth=1;c.beginPath();c.moveTo(wx,sy+2);c.lineTo(wx+hash*8-4,sy-(slot===0?3+hash*7:hash*2));c.stroke();}
        if(p.ceiling){c.strokeStyle='#050810aa';c.lineWidth=8;c.beginPath();c.moveTo(p.x,p.y+p.h);c.lineTo(p.x+p.w,y2+p.h);c.stroke();for(let wx=Math.ceil(start/53)*53;wx<end;wx+=53){const hash=Math.abs(Math.sin(wx*9.39)*1437)%1,bottom=e.surface(p,wx)+p.h,length=6+hash*25;c.fillStyle=slot===3?'#34382bcc':'#252d36cc';c.beginPath();c.moveTo(wx-6-hash*7,bottom-3);c.quadraticCurveTo(wx-2,bottom+length*.35,wx+hash*9,bottom+length);c.quadraticCurveTo(wx+7,bottom+length*.35,wx+10,bottom-3);c.fill();if(slot===3){c.strokeStyle='#5b604655';c.lineWidth=1.5;c.beginPath();c.moveTo(wx+3,bottom-10);c.quadraticCurveTo(wx+15,bottom+length,wx+8,bottom+length+15);c.stroke();}}}

        if(p.moving){c.strokeStyle='#c0ccbb77';c.lineWidth=1.5;for(const x of [p.x+15,p.x+p.w-15]){c.beginPath();c.moveTo(x,p.y-160);c.lineTo(x,p.y+5);c.stroke();}}
      }c.restore();
    }
    drawVolumetricFlame(x,y,scale=1,intensity=1,seed=0){
      const c=this.ctx,t=this.time;
      const flicker=.9+Math.sin(t*13+seed*3.1)*.09+Math.cos(t*21+seed*1.9)*.06;
      const s=scale*flicker;
      c.save();
      // Rising dark soot smoke billows behind flame
      for(let i=0;i<4;i++){
        const phase=(t*.62+seed*.37+i*.25)%1;
        const sx=x+Math.sin(t*2.6+seed+i*2.4)*13*s*phase+(i%2?4:-4)*s*phase;
        const sy=y-26*s-phase*66*s;
        const r=(6+phase*16)*s;
        c.globalAlpha=(1-phase)*.28*intensity;
        const sg=c.createRadialGradient(sx,sy,0,sx,sy,r);
        sg.addColorStop(0,'rgba(18,12,10,0.88)');sg.addColorStop(1,'transparent');
        c.fillStyle=sg;c.fillRect(sx-r,sy-r,r*2,r*2);
      }
      // Ambient warm firelight scatter
      this.glow(x,y-18*s,82*s,'#e85210',.34*intensity);
      // Outer deep-crimson turbulent wildfire tongues (asymmetric S-curves, not rounded blobs)
      const outer=[
        {ox:-9*s,h:34*s,w:8*s,sp:14,p:.4},
        {ox:8*s,h:31*s,w:7.5*s,sp:17,p:2.1},
        {ox:-3*s,h:48*s,w:11*s,sp:11,p:1.2},
        {ox:4*s,h:43*s,w:10*s,sp:15,p:3.6}
      ];
      for(let i=0;i<outer.length;i++){
        const tg=outer[i],wave=Math.sin(t*tg.sp+seed+tg.p)*8*s,mid=Math.cos(t*(tg.sp*.7)+seed+i)*5*s;
        const tipX=x+tg.ox+wave,tipY=y-tg.h*(.86+.2*Math.sin(t*9+i*1.7+seed));
        const grad=c.createLinearGradient(x+tg.ox,y+2*s,tipX,tipY);
        grad.addColorStop(0,'rgba(255,120,24,0.92)');grad.addColorStop(.52,'rgba(220,44,10,0.78)');grad.addColorStop(1,'rgba(120,12,4,0)');
        c.globalAlpha=.84*intensity;c.fillStyle=grad;
        c.beginPath();
        c.moveTo(x+tg.ox-tg.w,y+2*s);
        c.bezierCurveTo(x+tg.ox-tg.w*.9+mid,y-tg.h*.35,tipX-tg.w*.25-mid*.6,tipY+tg.h*.32,tipX,tipY);
        c.bezierCurveTo(tipX+tg.w*.3-mid*.4,tipY+tg.h*.34,x+tg.ox+tg.w*.95+mid*.5,y-tg.h*.3,x+tg.ox+tg.w,y+2*s);
        c.closePath();c.fill();
      }
      // Inner incandescent amber-gold flickering tongues (additive)
      c.globalCompositeOperation='lighter';
      const inner=[
        {ox:-3*s,h:35*s,w:6.5*s,sp:16,p:1.1},
        {ox:2.5*s,h:30*s,w:6*s,sp:19,p:2.8},
        {ox:0,h:40*s,w:7.5*s,sp:13,p:4.2}
      ];
      for(let i=0;i<inner.length;i++){
        const tg=inner[i],sway=Math.sin(t*tg.sp+seed+tg.p)*6*s,tipX=x+tg.ox+sway,tipY=y-tg.h;
        const grad=c.createLinearGradient(x,y,tipX,tipY);
        grad.addColorStop(0,'rgba(255,252,218,0.95)');grad.addColorStop(.48,'rgba(255,172,46,0.75)');grad.addColorStop(1,'rgba(255,80,14,0)');
        c.globalAlpha=(i===2?.82:.62)*intensity;c.fillStyle=grad;
        c.beginPath();
        c.moveTo(x+tg.ox-tg.w,y+1*s);
        c.quadraticCurveTo(x+tg.ox-tg.w*.6-sway*.3,y-tg.h*.5,tipX,tipY);
        c.quadraticCurveTo(x+tg.ox+tg.w*.6+sway*.3,y-tg.h*.45,x+tg.ox+tg.w,y+1*s);
        c.closePath();c.fill();
      }
      // Rising glowing ember sparks
      for(let i=0;i<5;i++){
        const ph=(t*1.35+seed*.5+i*.2)%1;
        const ex=x+Math.sin(t*6.5+i*3.4+seed)*16*s*ph+(i-2)*3*s,ey=y-12*s-ph*72*s;
        c.globalAlpha=(1-ph)*.92*intensity;
        this.ellipse(ex,ey,1.1*s,2.4*s,i%2?'#fff2b0':'#ff8426');
      }
      c.restore();
    }
    drawFractalLightning(x1,y1,x2,y2,seed=0,thickness=2.4,forks=2,color='#9ee8ff'){
      const c=this.ctx,step=Math.floor(this.time*24);
      const rand=n=>{const v=Math.sin((seed*97.3+step*17.1+n*43.7)*12.9898)*43758.5453;return v-Math.floor(v);};
      const buildSegment=(ax,ay,bx,by,depth,disp,tag)=>{
        let pts=[{x:ax,y:ay},{x:bx,y:by}];
        for(let d=0;d<depth;d++){
          const next=[pts[0]];
          for(let i=0;i<pts.length-1;i++){
            const p0=pts[i],p1=pts[i+1],dx=p1.x-p0.x,dy=p1.y-p0.y,len=Math.hypot(dx,dy)||1;
            const nx=-dy/len,ny=dx/len,off=(rand(tag*31+d*19+i*7)-.5)*2*disp;
            next.push({x:(p0.x+p1.x)*.5+nx*off,y:(p0.y+p1.y)*.5+ny*off});
            next.push(p1);
          }
          pts=next;disp*=.55;
        }
        return pts;
      };
      const dist=Math.hypot(x2-x1,y2-y1),mainPts=buildSegment(x1,y1,x2,y2,4,Math.min(48,Math.max(12,dist*.18)),1);
      const branches=[];
      for(let f=0;f<forks;f++){
        const idx=Math.max(2,Math.min(mainPts.length-3,Math.floor(mainPts.length*(.28+f*.32))));
        const origin=mainPts[idx],ang=Math.atan2(y2-y1,x2-x1)+(rand(f*13+5)-.5)*1.45,blen=dist*(.22+rand(f*11+3)*.22);
        branches.push(buildSegment(origin.x,origin.y,origin.x+Math.cos(ang)*blen,origin.y+Math.sin(ang)*blen,3,blen*.2,f+5));
      }
      const strokePath=pts=>{c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)c.lineTo(pts[i].x,pts[i].y);c.stroke();};
      c.save();
      c.globalCompositeOperation='lighter';
      c.lineCap='round';c.lineJoin='round';
      // Layer 1: Wide electric violet-blue glow
      c.strokeStyle='rgba(120,126,255,0.34)';c.lineWidth=thickness*4.4;strokePath(mainPts);
      for(const b of branches){c.lineWidth=thickness*2.5;strokePath(b);}
      // Layer 2: Intense cyan-electric body
      c.strokeStyle=color;c.globalAlpha=.88;c.lineWidth=thickness*1.85;strokePath(mainPts);
      for(const b of branches){c.lineWidth=thickness*1.05;strokePath(b);}
      // Layer 3: Pure incandescent white core filament
      c.strokeStyle='#ffffff';c.globalAlpha=1;c.lineWidth=Math.max(.9,thickness*.72);strokePath(mainPts);
      for(const b of branches){c.lineWidth=Math.max(.7,thickness*.45);strokePath(b);}
      this.glow(x1,y1,26*thickness*.5,color,.5);
      this.glow(x2,y2,36*thickness*.5,color,.65);
      c.restore();
    }
    passages(e){
      const c=this.ctx;
      for(const pass of e.passages||[]){
        const x=pass.x-e.camera,y=pass.y;
        if(x<-140||x>W+140)continue;
        const down=pass.kind==='down';
        c.save();
        if(down){
          // Carved stone crypt archway leading underground
          this.glow(x,y-48,110,'#5ae0b8',.32+Math.sin(this.time*3)*.08);
          c.fillStyle='#10181f';
          c.beginPath();c.arc(x,y-46,34,Math.PI,0);c.lineTo(x+34,y);c.lineTo(x-34,y);c.closePath();c.fill();
          // Descending stone steps inside dark stairwell
          for(let s=0;s<4;s++){c.fillStyle=`rgba(86,104,108,${.48-s*.1})`;c.fillRect(x-22+s*3,y-10-s*9,44-s*6,5);}
          // Carved stone arch frame & glowing emerald runes
          c.strokeStyle='#637574';c.lineWidth=9;c.beginPath();c.arc(x,y-46,36,Math.PI,0);c.lineTo(x+36,y);c.moveTo(x-36,y);c.lineTo(x-36,y-46);c.stroke();
          c.strokeStyle='#7cf4ccaa';c.lineWidth=2;c.beginPath();c.arc(x,y-46,30,Math.PI+.15,-.15);c.stroke();
          c.fillStyle='#c4ffea';c.font='bold 10px Georgia';c.textAlign='center';
          c.fillText('▼ SUBTERRÂNEO',x,y-96+Math.sin(this.time*3)*3);
        }else{
          // Ascending shaft with radiant beam of light from the surface
          c.save();c.globalCompositeOperation='screen';
          const beam=c.createLinearGradient(x,y-250,x,y);
          beam.addColorStop(0,'rgba(176,245,220,0.42)');beam.addColorStop(1,'rgba(110,210,190,0.04)');
          c.fillStyle=beam;c.beginPath();c.moveTo(x-22,y-250);c.lineTo(x+22,y-250);c.lineTo(x+44,y);c.lineTo(x-44,y);c.closePath();c.fill();
          c.restore();
          this.glow(x,y-45,95,'#9ef5d8',.34);
          c.strokeStyle='#869d98';c.lineWidth=4;
          for(let r=0;r<7;r++){const ry=y-14-r*26;c.beginPath();c.moveTo(x-16,ry);c.lineTo(x+16,ry);c.stroke();}
          c.beginPath();c.moveTo(x-16,y);c.lineTo(x-16,y-190);c.moveTo(x+16,y);c.lineTo(x+16,y-190);c.stroke();
          c.fillStyle='#d4fff0';c.font='bold 10px Georgia';c.textAlign='center';
          c.fillText('▲ SUBIR À SUPERFÍCIE',x,y-206+Math.sin(this.time*3)*3);
        }
        c.restore();
      }
    }
    puzzles(e){
      const c=this.ctx;
      for(const puzzle of e.puzzles||[]){
        // Connect active conduit pillars with continuous fractal lightning arcs
        if(puzzle.kind==='conduits'){
          const lit=puzzle.nodes.filter(n=>n.lit);
          for(let i=0;i<lit.length-1;i++){
            const a=lit[i],b=lit[i+1];
            if(a.x-e.camera>-200&&a.x-e.camera<W+200||b.x-e.camera>-200&&b.x-e.camera<W+200){
              this.drawFractalLightning(a.x-e.camera,a.y-58,b.x-e.camera,b.y-58,i*13+7,1.6,1,'#8ee6ff');
            }
          }
          if(puzzle.solved&&puzzle.vault&&lit.length){
            const last=lit[lit.length-1];
            if(Math.abs(last.x-e.camera-W/2)<W)this.drawFractalLightning(last.x-e.camera,last.y-58,puzzle.vault.x-e.camera,puzzle.vault.y-38,99,1.8,1,'#ffe28a');
          }
        }
        // Draw each puzzle node (Brazier / Conduit Obelisk / Lever / Pressure Plate)
        for(let idx=0;idx<puzzle.nodes.length;idx++){
          const node=puzzle.nodes[idx],x=node.x-e.camera,y=node.y;
          if(x<-120||x>W+120)continue;
          c.save();
          if(puzzle.kind==='braziers'){
            // Wrought-iron brazier bowl
            c.fillStyle='#3b3532';c.fillRect(x-14,y-16,28,16);
            c.fillStyle='#594c44';c.beginPath();c.moveTo(x-22,y-36);c.lineTo(x+22,y-36);c.lineTo(x+15,y-16);c.lineTo(x-15,y-16);c.closePath();c.fill();
            c.strokeStyle=node.lit?'#ffb866':'#756960';c.lineWidth=2;c.stroke();
            if(node.lit){
              this.drawVolumetricFlame(x,y-34,.95,1,idx*5+x*.01);
            }else{
              c.fillStyle='#1f1918';this.ellipse(x,y-35,14,4,'#261e1d');
              this.glow(x,y-38,28,'#ff9648',.14+Math.sin(this.time*4+idx)*.07);
            }
          }else if(puzzle.kind==='conduits'){
            // Runic storm obelisk
            const g=c.createLinearGradient(x-16,y,x+16,y);
            g.addColorStop(0,'#212b3a');g.addColorStop(.5,'#4b5f7a');g.addColorStop(1,'#18212d');
            c.fillStyle=g;c.beginPath();c.moveTo(x-16,y);c.lineTo(x-11,y-52);c.lineTo(x,y-68);c.lineTo(x+11,y-52);c.lineTo(x+16,y);c.closePath();c.fill();
            c.strokeStyle=node.lit?'#9ceaff':'#566b85';c.lineWidth=1.8;c.stroke();
            const cy=y-58+Math.sin(this.time*4+idx)*3;
            this.glow(x,cy,node.lit?65:28,node.lit?'#8ce6ff':'#6a88b8',node.lit?.55:.16);
            c.fillStyle=node.lit?'#e8fbff':'#537299';
            c.beginPath();c.moveTo(x,cy-12);c.lineTo(x+8,cy);c.lineTo(x,cy+12);c.lineTo(x-8,cy);c.closePath();c.fill();
          }else if(node.label&&node.label.includes('Placa')){
            // Stone pressure plate on floor
            const depressed=node.lit?5:0;
            c.fillStyle='#3d4549';c.fillRect(x-30,y-10+depressed,60,10-depressed);
            c.strokeStyle=node.lit?'#ffe084':'#8da2a8';c.lineWidth=2;c.strokeRect(x-30,y-10+depressed,60,10-depressed);
            this.glow(x,y-6,node.lit?52:26,'#ffd97d',node.lit?.45:.15);
          }else{
            // Ancient mechanical crypt lever
            c.fillStyle='#3a3530';c.fillRect(x-18,y-12,36,12);
            const ang=node.lit?.52:-.52;
            c.save();c.translate(x,y-10);c.rotate(ang);
            c.strokeStyle='#b89e74';c.lineWidth=5;c.beginPath();c.moveTo(0,0);c.lineTo(0,-38);c.stroke();
            c.fillStyle=node.lit?'#7cf4cc':'#f4a460';c.beginPath();c.arc(0,-42,7,0,Math.PI*2);c.fill();
            c.restore();
            this.glow(x,y-42,36,node.lit?'#7cf4cc':'#f4a460',node.lit?.4:.18);
          }
          // Overhead indicator + timer ring when active
          if(!puzzle.solved){
            c.font='bold 10px Georgia';c.textAlign='center';
            c.fillStyle=node.lit?'#ffe49c':'#c8dce0';
            const tag=puzzle.cooldown>0?`RECARGA ${Math.ceil(puzzle.cooldown)}s`:node.lit?'✓ ATIVO':node.label.toUpperCase();
            c.fillText(tag,x,y-82);
            if(node.lit&&puzzle.timer>0&&puzzle.timerMax>0){
              const ratio=clamp(puzzle.timer/puzzle.timerMax,0,1);
              c.strokeStyle='#ffb85c';c.lineWidth=2.5;c.beginPath();c.arc(x,y-54,18,-Math.PI/2,-Math.PI/2+Math.PI*2*ratio);c.stroke();
            }
          }
          c.restore();
        }
        // Stone Gate blocking vault until puzzle is solved
        if(puzzle.gate){
          const g=puzzle.gate,gx=g.x-e.camera,lift=g.h*g.open,gy=g.y-lift;
          if(gx>-120&&gx<W+120&&g.open<.99){
            c.save();
            const grad=c.createLinearGradient(gx,gy,gx+g.w,gy);
            grad.addColorStop(0,'#1f262c');grad.addColorStop(.5,'#576368');grad.addColorStop(1,'#182025');
            c.fillStyle=grad;c.fillRect(gx,gy,g.w,g.h);
            c.strokeStyle=puzzle.solved?'#ffe292':'#8a7054';c.lineWidth=2;c.strokeRect(gx+2,gy+2,g.w-4,g.h-4);
            // Glowing lock runes on stone gate
            for(let r=0;r<3;r++){
              c.fillStyle=puzzle.solved?'#8ef5d0':'#ff8a54';
              c.fillRect(gx+g.w/2-4,gy+36+r*48,8,16);
            }
            c.font='bold 10px Georgia';c.textAlign='center';c.fillStyle='#f6d49c';
            c.fillText(puzzle.solved?'ABRINDO...':'PORTÃO SELADO',gx+g.w/2,gy-10);
            c.restore();
          }
        }
        // Runic Treasure Vault / Chest
        if(puzzle.vault){
          const v=puzzle.vault,vx=v.x-e.camera,vy=v.y;
          if(vx>-120&&vx<W+120){
            c.save();
            this.ellipse(vx,vy+2,32,6,'#0008');
            const unlocked=puzzle.solved&&!v.opened;
            if(unlocked)this.glow(vx,vy-24,84,'#ffd86e',.48+Math.sin(this.time*5)*.12);
            c.fillStyle=v.opened?'#2a2420':unlocked?'#7a5422':'#383640';
            c.fillRect(vx-26,vy-34,52,34);
            c.fillStyle=v.opened?'#1d1815':unlocked?'#c89236':'#525060';
            c.fillRect(vx-28,vy-42,56,11);
            c.strokeStyle=unlocked?'#fff0a8':'#7e7b8a';c.lineWidth=2;c.strokeRect(vx-26,vy-34,52,34);
            // Center clasp
            c.fillStyle=unlocked?'#fff2b2':'#9490a4';c.fillRect(vx-5,vy-35,10,14);
            c.font='bold 10px Georgia';c.textAlign='center';
            c.fillStyle=v.opened?'#869492':unlocked?'#ffe89e':'#b6b8cc';
            c.fillText(v.opened?'COFRE ABERTO':unlocked?`${v.label.toUpperCase()} · [E]`:`SELADO (${puzzle.nodes.filter(n=>n.lit).length}/${puzzle.nodes.length})`,vx,vy-54);
            c.restore();
          }
        }
      }
    }
    decorations(e){
      const c=this.ctx;
      for(const d of e.decor||[]){
        const x=d.x-e.camera,y=d.y;if(x<-120||x>W+120)continue;
        if(d.type==='torch'){
          c.strokeStyle='#6c6555';c.lineWidth=4;c.beginPath();c.moveTo(x,y);c.lineTo(x,y-49);c.stroke();
          c.fillStyle='#4a4138';c.fillRect(x-7,y-53,14,6);
          this.drawVolumetricFlame(x,y-50,.68,.9,x*.02);
        }
        if(d.type==='pillar'){
          const g=c.createLinearGradient(x-11,y,x+11,y);g.addColorStop(0,'#222b30');g.addColorStop(.5,'#7d807066');g.addColorStop(1,'#18272b');
          c.fillStyle=g;c.fillRect(x-10,y-108,20,108);c.fillRect(x-15,y-109,30,7);c.fillRect(x-13,y-9,26,9);
        }
      }
    }
    breakables(e){
      const c=this.ctx;
      for(const object of e.breakables||[]){
        const x=object.x-e.camera,y=object.y;if(x<-100||x>W+100)continue;
        this.ellipse(x+object.w/2,y+object.h,object.w*.6,6,'#06121a88');
        if(object.broken){
          c.fillStyle=object.kind==='conductor'?'#c49e70':object.id==='eclipse-cache'?'#9a73b5':'#8bb6c7';for(let i=0;i<5;i++){const sx=x+5+i*10,sy=y+object.h-3;c.beginPath();c.moveTo(sx-4,sy);c.lineTo(sx+(i%2?3:-2),sy-8-i%3*4);c.lineTo(sx+6,sy+2);c.closePath();c.fill();}continue;
        }
        if(object.kind==='conductor'){
          const cx=x+28,glow=.2+Math.sin(this.time*5)*.08;
          this.glow(cx,y+30,42,'#f1cf83',glow);c.fillStyle='#4d3b31';c.fillRect(x+8,y+114,40,16);c.fillStyle='#ba925b';c.fillRect(x+13,y+56,8,58);c.fillRect(x+35,y+56,8,58);c.fillRect(x+9,y+109,38,7);
          c.strokeStyle='#e7bc72';c.lineWidth=3;c.beginPath();c.moveTo(x+17,y+67);c.lineTo(x+4,y+43);c.lineTo(x+11,y+18);c.moveTo(x+39,y+67);c.lineTo(x+52,y+43);c.lineTo(x+45,y+18);c.stroke();
          c.fillStyle='#f8db9b';c.strokeStyle='#fff2c0';c.lineWidth=1.5;c.beginPath();c.moveTo(cx,y+7);c.lineTo(x+42,y+30);c.lineTo(cx,y+56);c.lineTo(x+14,y+30);c.closePath();c.fill();c.stroke();
          this.drawFractalLightning(cx,y+56,cx,y+108,x*.1,1.4,1,'#9ee8ff');
          if(Math.abs(e.player.x+e.player.w/2-object.x-28)<180&&Math.abs(e.player.y+e.player.h-object.y-object.h)<190){c.font='10px Georgia';c.textAlign='center';c.fillStyle='#ffe4aa';c.fillText(object.name.toUpperCase(),cx,y-26);c.fillStyle='#dbe9ec';c.fillText('ATAQUE · CONTÉM O ECLIPSE',cx,y-12);}
          continue;
        }
        const eclipse=object.id==='eclipse-cache',g=c.createLinearGradient(x,y,x+object.w,y);
        if(eclipse){g.addColorStop(0,'#351f4f');g.addColorStop(.4,'#9c72d6');g.addColorStop(.55,'#623d91');g.addColorStop(1,'#221333');}
        else{g.addColorStop(0,'#25495e');g.addColorStop(.4,'#9fd2df');g.addColorStop(.55,'#547f98');g.addColorStop(1,'#1b354e');}
        c.fillStyle=g;c.strokeStyle=eclipse?'#ffd54f':'#bee6ed';c.lineWidth=1.5;c.beginPath();c.moveTo(x+28,y);c.lineTo(x+54,y+21);c.lineTo(x+47,y+85);c.lineTo(x+28,y+94);c.lineTo(x+9,y+85);c.lineTo(x+2,y+21);c.closePath();c.fill();c.stroke();
        c.strokeStyle=eclipse?'#ffe082aa':'#e1f4ed99';c.lineWidth=2;c.beginPath();c.moveTo(x+28,y+8);c.lineTo(x+18,y+43);c.lineTo(x+31,y+61);c.lineTo(x+25,y+83);if(object.hp<object.maxHp){c.moveTo(x+18,y+43);c.lineTo(x+5,y+49);c.moveTo(x+31,y+61);c.lineTo(x+49,y+70);}c.stroke();
        c.fillStyle=eclipse?'#ffca28':'#cbd4c6';c.fillRect(x+11,y+17,34,4);c.fillRect(x+12,y+76,32,4);
        if(Math.abs(e.player.x+e.player.w/2-object.x-object.w/2)<160&&Math.abs(e.player.y+e.player.h-object.y-object.h)<170){c.font='10px Georgia';c.textAlign='center';c.fillStyle=eclipse?'#f3e8ff':'#d9edf2';c.fillText(object.name.toUpperCase()+' · ATAQUE',x+28,y-14);}
      }
    }
    telegraphs(e){
      const c=this.ctx;
      for(const tg of e.telegraphs||[]){
        const progress=clamp(1-tg.t/Math.max(.01,tg.max),0,1),x=tg.x-e.camera,y=tg.y;
        c.save();
        if(tg.kind==='circle'){
          const r=tg.w;
          c.globalAlpha=.14+progress*.16;c.fillStyle=tg.color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
          c.globalAlpha=.68;c.strokeStyle=tg.color;c.lineWidth=2;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
          c.globalAlpha=.35;c.beginPath();c.arc(x,y,r*progress,0,Math.PI*2);c.fill();
        }else{
          c.globalAlpha=.16+progress*.14;c.fillStyle=tg.color;c.fillRect(x,y,tg.w,tg.h);
          c.globalAlpha=.42+progress*.32;c.fillRect(x,y+tg.h*(1-progress),tg.w,tg.h*progress);
          c.globalAlpha=.85;c.strokeStyle=tg.color;c.lineWidth=1.6;c.strokeRect(x,y,tg.w,tg.h);
        }
        c.restore();
      }
    }
    orbs(e){
      const c=this.ctx;
      for(const o of e.orbs||[]){
        const x=o.x-e.camera,y=o.y;if(x<-40||x>W+40)continue;
        const crimson=o.kind==='crimson',color=crimson?'#ff6e84':'#ffe184';
        this.glow(x,y,crimson?34:24,color,.45);
        c.save();c.globalCompositeOperation='screen';
        this.ellipse(x,y,crimson?6:4.5,crimson?6:4.5,color);
        this.ellipse(x,y,crimson?2.6:2,crimson?2.6:2,'#fff9e6');
        c.restore();
      }
    }
    gate(e,menu=false,station=null){
      const c=this.ctx,cp=station||e.checkpoint,x=cp.x-e.camera,y=cp.y,active=menu||station?menu||!station?.used&&e.shrineClear(station):e.cleared,color=station?'#88d9c0':'#98e9ca';
      this.ellipse(x,y+3,42,8,'#0008');const g=c.createLinearGradient(x-40,0,x+40,0);g.addColorStop(0,'#263130');g.addColorStop(.45,'#858773');g.addColorStop(1,'#253638');c.fillStyle=g;c.fillRect(x-36,y-12,72,12);c.fillRect(x-24,y-26,48,14);
      for(const dir of [-1,1]){c.fillStyle=g;c.fillRect(x+dir*36-5,y-112,10,86);c.fillStyle='#e5d8a688';c.fillRect(x+dir*36-2,y-105,2,63);}
      const cy=y-87+Math.sin(this.time*2)*5;this.glow(x,cy,125,color,active?.38:.08);c.save();c.translate(x,cy);c.rotate(Math.sin(this.time)*.09);const crystal=c.createLinearGradient(-17,-32,17,32);crystal.addColorStop(0,active?'#effff2':'#668482');crystal.addColorStop(.5,active?'#6ee0b3':'#2b484b');crystal.addColorStop(.51,active?'#c5ffe8':'#557677');crystal.addColorStop(1,active?'#298379':'#283639');c.fillStyle=crystal;c.beginPath();c.moveTo(0,-33);c.lineTo(17,-1);c.lineTo(0,32);c.lineTo(-17,-1);c.closePath();c.fill();c.strokeStyle='#e5fff380';c.lineWidth=.7;c.stroke();c.restore();
      if(active){c.save();c.strokeStyle='#b7f9d677';c.lineWidth=.9;c.beginPath();c.ellipse(x,cy,30,48,Math.sin(this.time*.7)*.25,0,Math.PI*2);c.stroke();c.restore();}
      if(!menu){c.font='10px Georgia';c.textAlign='center';c.fillStyle=active?'#e0e9c4':'#839c92';c.fillText(station?station.used?'SANTUÁRIO USADO':active?'SANTUÁRIO':'ELIMINE OS INIMIGOS':active?'PORTAL DE SAÍDA':'PORTAL SELADO',x,y-151);}
    }
    pose(sheet,index,cols,rows,size=158){
      if(!sheet)return;const w=sheet.width/cols,h=sheet.height/rows;
      this.ctx.drawImage(sheet,index%cols*w,Math.floor(index/cols)*h,w,h,-size/2,-size*300/320,size,size);
    }
    damageOverlay(body){
      const c=this.ctx,h=body.h,w=body.w,t=this.time;
      if(body.burn>0){
        this.drawVolumetricFlame(-w*.18,-h*.22,.58,.85,body.id||1);
        this.drawVolumetricFlame(w*.2,-h*.48,.48,.75,(body.id||2)+4);
      }
      if((body.shockVisual||body.shock)>0){
        this.drawFractalLightning(-w*.35,-h*.9,w*.32,-h*.18,(body.id||3)+1,1.4,2,'#a4ebff');
        this.drawFractalLightning(w*.28,-h*.8,-w*.28,-h*.28,(body.id||3)+9,1.1,1,'#d4b8ff');
      }
      if((body.frostVisual||body.slow)>0){c.save();c.globalCompositeOperation='screen';this.glow(0,-h*.5,h*.85,'#9adbef',.24);for(let i=0;i<7;i++){const x=Math.sin(i*2.7)*w*.5,y=-h*(.1+i/8),length=7+Math.sin(t*3+i)*2.5;c.fillStyle=i%2?'#e5fbffcc':'#74c9eacc';c.beginPath();c.moveTo(x,y-length);c.lineTo(x+4.5,y);c.lineTo(x,y+3.5);c.lineTo(x-3.5,y);c.fill();}c.restore();}
      if((body.poisonVisual||body.venom)>0){for(let i=0;i<5;i++){const phase=(t*.6+i*.21)%1;this.ellipse(Math.sin(t+i*2)*w*.5,-h*phase,2.5+phase*2.5,3.5,'#a5cf6b77');}}
      if(body.bleed>0)this.ellipse(-w*.14,-h*.52,4,8,'#982b39aa');
    }
    hero(p,e,ghost=false){
      const c=this.ctx,x=p.x-e.camera+p.w/2,y=p.y+p.h,t=this.time;
      if(p.ground)this.ellipse(x,y+3,23,5,'#0008');c.save();c.translate(x,y);c.scale(p.dir,1);if(ghost)c.globalAlpha=.28;
      if(!ghost&&p.overdrive>0){
        this.drawVolumetricFlame(0,-p.h*.35,1.05,.65,77);
        c.save();c.strokeStyle='#ffd97daa';c.lineWidth=1.8;c.beginPath();c.ellipse(0,-p.h*.52,32+Math.sin(t*12)*3,58+Math.cos(t*10)*3,0,0,Math.PI*2);c.stroke();c.restore();
      }
      if(!ghost&&p.reflexBuff>0){
        this.glow(0,-p.h*.52,72,'#ffe9a3',.42);
        c.save();c.strokeStyle='#fff1b5cc';c.lineWidth=1.6;c.setLineDash([6,4]);c.beginPath();c.ellipse(0,-p.h*.52,36,60,t*1.5,0,Math.PI*2);c.stroke();c.restore();
      }
      if(!ghost&&p.slam){
        this.glow(0,-p.h*.4,78,'#ffaa55',.52);
        c.save();c.globalCompositeOperation='screen';const trail=c.createLinearGradient(0,-p.h-80,0,0);trail.addColorStop(0,'transparent');trail.addColorStop(1,'#ffd588dd');c.fillStyle=trail;c.beginPath();c.moveTo(-20,-p.h*.2);c.lineTo(0,-p.h-84);c.lineTo(20,-p.h*.2);c.closePath();c.fill();c.restore();
      }
      const q=Rig.pose(p,t),sheet=this.assets[q.sheet];c.translate(q.dx,q.dy);c.rotate(q.angle);c.scale(q.sx||1,q.sy||1);
      if(p.hurtAnim>0)c.filter='brightness(1.25)';else if(p.overdrive>0&&!ghost)c.filter='brightness(1.12) saturate(1.18)';
      if(sheet)this.pose(sheet,q.index,q.cols,q.rows,q.size);else this.pose(this.assets.motion,q.index%12,4,3,146);c.filter='none';
      if(!ghost){
        this.damageOverlay(p);
        if((p.maxShield||0)>0&&(p.shield||0)>0){
          const ratio=clamp(p.shield/p.maxShield,0,1),recharging=p.shield<p.maxShield&&(p.shieldDelay||0)<=0;
          const flash=p.shieldFlash>0?1:0;
          const auraCol=flash?'#d6fbff':recharging?'#9ceeff':'#76daf6';
          this.glow(0,-p.h*.52,58+flash*16,auraCol,.14+ratio*.18+flash*.28);
          c.save();
          c.globalCompositeOperation='screen';
          c.strokeStyle=auraCol;
          c.globalAlpha=.18+ratio*.24+flash*.28;
          c.lineWidth=1.2+flash*1.4;
          c.beginPath();c.ellipse(0,-p.h*.53,35+flash*4,57+flash*3,0,0,Math.PI*2);c.stroke();
          // Concentric oval arc indicating remaining Aegis integrity cleanly around the hero
          c.lineWidth=2.4+flash*1.4;
          c.globalAlpha=.36+ratio*.44+(recharging?Math.sin(t*14)*.12:0);
          c.beginPath();c.ellipse(0,-p.h*.53,35+flash*4,57+flash*3,0,-Math.PI*.5,-Math.PI*.5+Math.PI*2*ratio);c.stroke();
          c.restore();
        }
        if(p.postDash>0&&p.aegis){c.save();c.strokeStyle='#95e7d166';c.lineWidth=1;c.beginPath();c.ellipse(0,-p.h*.58,36,58,0,0,Math.PI*2);c.stroke();c.restore();}
        if(p.fire||p.frost||p.lightning||p.poison){const color=e.elementColor();this.glow(25,-45,32,color,.3);}
      }c.restore();
    }
    enemy(a,e){
      const c=this.ctx,x=a.x-e.camera+a.w/2,y=a.y+a.h;if(x<-160||x>W+160)return;
      if(!['bat','wisp'].includes(a.type))this.ellipse(x,y+3,a.w*.45,5,'#0007');c.save();c.translate(x,y);c.scale(a.dir||1,1);
      let sheet=this.assets.mobMotion,index=0,rows=4,size=a.h*2.01;
      if(a.type==='boss'){
        sheet=this.assets[REGIONS[e.biome].bossArt||['bossRoot','bossEclipse','bossForge'][e.biome]];rows=2;index=a.action==='windup'?(a.actionTime>.3?4:5):a.action==='charge'||a.action==='leap'?6:a.action==='recover'?7:Math.abs(a.vx)>10?Math.floor(a.age*5)%4:0;size=a.h*2.21;
      }else if(['bulwark','archer','spider','hellhound'].includes(a.type)){sheet=this.assets.newMobs;rows=4;const row=['bulwark','archer','spider','hellhound'].indexOf(a.type);index=row*4+(a.action==='windup'?2:a.action==='attack'||a.action==='charge'?3:Math.abs(a.vx)>15?Math.floor(a.age*7)%2:0);size=a.h*512/300;
      }else if(a.type==='wisp'){sheet=this.assets.wispMotion;rows=2;index=a.action==='windup'?4+Math.floor(a.age*8)%2:a.action==='attack'?6:a.action==='recover'?7:Math.floor(a.age*8)%4;size=90;this.glow(0,-a.h*.5,65,'#afabff',.3);
      }else if(a.type==='caster'){
        sheet=this.assets.casterMotion;rows=3;index=a.hitReact>0?9:a.action==='windup'?(a.actionTime>.3?4:5):a.action==='attack'?6:a.action==='recover'?7:Math.abs(a.vx)>12?Math.floor(a.age*7)%4:8;size=a.h*2.14;
      }else if(a.type==='bat'){index=12+Math.floor(a.age*13)%4;size=107;}
      else if(a.type==='brute'){index=8+(a.action==='windup'?1:a.action==='attack'?2:a.action==='recover'?3:0);size=a.h*2.21;}
      else{index=a.action==='windup'?4:a.action==='attack'?(a.animTime<.1?5:6):a.action==='recover'?7:Math.floor(a.age*7)%4;}
      const bob=a.type==='bat'?Math.sin(a.age*9)*2.5:a.type==='caster'?Math.sin(a.age*3)*2.5:Math.abs(a.vx)>15?-Math.abs(Math.sin(a.age*7))*2.2:0;
      const sx=a.action==='windup'?.93:a.action==='attack'||a.action==='charge'?1.08:a.hitReact>0?.92:1;
      const sy=a.action==='windup'?1.06:a.action==='attack'||a.action==='charge'?.94:a.hitReact>0?1.06:1;
      c.translate(a.hitReact>0?-Math.sin(a.hitReact/.18*Math.PI)*5:0,bob);
      c.rotate(a.stagger>0?Math.sin(this.time*18)*.06:a.hitReact>0?-.06*Math.sin(a.hitReact/.18*Math.PI):a.action==='charge'?.095:a.action==='windup'?-.045:0);
      c.scale(sx,sy);
      if(a.shockVisual>0)c.translate(Math.sin(this.time*73)*1.8,Math.cos(this.time*61)*.5);
      if(a.type==='boss'&&a.phase===2){
        this.drawVolumetricFlame(0,-a.h*.25,1.25,.55,a.id||9);
        this.glow(0,-a.h*.52,a.h*1.25,'#ff5e3a',.4+Math.sin(this.time*7)*.09);
      }
      if(a.flash>0)c.filter='brightness(1.38)';else if(a.stagger>0)c.filter='brightness(1.22) sepia(.28)';else if(a.slow>0)c.filter='sepia(.3) hue-rotate(125deg)';else if(a.charred>.15)c.filter='brightness(.82) sepia(.18)';else if(a.type==='stalker')c.filter='sepia(.45) hue-rotate(315deg)';
      if(sheet)this.pose(sheet,index,4,rows,size);
      else this.pose(this.assets.creatures,a.type==='caster'?2:a.type==='bat'?1:a.type==='boss'?3+e.biome:0,4,2,size);
      c.filter='none';this.damageOverlay(a);
      const affix=a.affix&&AFFIXES?AFFIXES[a.affix]:null;
      if(a.elite){const acol=affix?affix.color:'#e9c785';this.glow(0,-a.h*.5,a.h,acol,.24);c.strokeStyle=acol+'99';c.lineWidth=1.4;c.beginPath();c.ellipse(0,-a.h*.48,a.w*.67,a.h*.59,0,0,Math.PI*2);c.stroke();}
      if(a.venom>0)this.glow(0,-a.h*.3,a.w,'#8ed354',.16);
      c.restore();
      // Unflipped enemy UI overlays (affix tag, stagger stars, windup !, HP + Poise bars)
      c.save();
      if(a.stagger>0){
        const syPos=a.y-24;
        for(let s=0;s<3;s++){const ang=this.time*6+s*Math.PI*2/3;this.ellipse(x+Math.cos(ang)*16,syPos+Math.sin(ang)*5,3,3,'#ffe38a');}
        c.fillStyle='#ffe38a';c.textAlign='center';c.font='bold 10px Georgia';c.fillText('ATORDOADO',x,syPos-9);
      }else if(a.action==='windup'){
        c.fillStyle='#ffdf94';c.textAlign='center';c.font='bold 18px Georgia';c.fillText('!',x,a.y-26);
      }
      if(a.gateGuard){c.fillStyle='#b3f5ff';c.textAlign='center';c.font='bold 11px Georgia';c.fillText('◆ SENTINELA',x,a.y-36);}
      else if(affix){c.fillStyle=affix.color;c.textAlign='center';c.font='bold 10px Georgia';c.fillText('◆ '+affix.name.toUpperCase(),x,a.y-25);}
      if(a.type!=='boss'&&a.hp<a.maxHp){
        const bw=a.w*1.3,bx=x-bw/2,by=a.y-16;
        c.fillStyle='#091019cc';c.fillRect(bx,by,bw,4);
        c.fillStyle=affix?affix.color:a.elite?'#dcbf82':REGIONS[e.biome].accent;c.fillRect(bx,by,bw*clamp(a.hp/a.maxHp,0,1),4);
        if(a.maxPoise>0&&a.stagger<=0){c.fillStyle='#091019aa';c.fillRect(bx,by+5,bw,2);c.fillStyle='#ffe184';c.fillRect(bx,by+5,bw*clamp(a.poise/a.maxPoise,0,1),2);}
      }else if(a.type==='boss'&&a.maxPoise>0&&a.poise<a.maxPoise&&a.stagger<=0){
        const bw=96,bx=x-bw/2,by=a.y-14;
        c.fillStyle='#091019cc';c.fillRect(bx,by,bw,3);c.fillStyle='#ffe184';c.fillRect(bx,by,bw*clamp(a.poise/a.maxPoise,0,1),3);
      }
      c.restore();
    }
    terrainEffects(e){
      const c=this.ctx,colors=root.Abyss.TERRAIN;
      for(const p of e.platforms){
        if(p.effect==='normal'||p.disabled||p.x-e.camera>W||p.x+p.w-e.camera<0)continue;
        const start=Math.max(p.x,e.camera-15),end=Math.min(p.x+p.w,e.camera+W+15);c.save();c.strokeStyle=colors[p.effect]?.color||'#b8d2bb';c.lineWidth=p.effect==='ice'?4:2;c.globalAlpha=.5;c.beginPath();c.moveTo(start-e.camera,e.surface(p,start)-1);c.lineTo(end-e.camera,e.surface(p,end)-1);c.stroke();
        for(let x=start+((this.time*(p.effect==='conveyor'?32:0))%38);x<end;x+=38){const sx=x-e.camera,y=e.surface(p,x);
          if(p.effect==='water'||p.effect==='mud'){this.ellipse(sx,y-1,22,p.effect==='water'?3:2,p.effect==='water'?'#74cbe544':'#69523488');if(p.effect==='water'){c.strokeStyle='#b0ddeb66';c.lineWidth=1;c.beginPath();c.moveTo(sx-10,y-3);c.quadraticCurveTo(sx,y-5+Math.sin(this.time*4+x)*2,sx+14,y-3);c.stroke();}}
          if(p.effect==='ice'){c.strokeStyle='#ddf9ff77';c.lineWidth=.8;c.beginPath();c.moveTo(sx,y+1);c.lineTo(sx+10,y+8);c.lineTo(sx+19,y+4);c.stroke();}
          if(p.effect==='lava'){if(Math.floor(x/38)%2===0)this.drawVolumetricFlame(sx,y-1,.35,.7,x*.05);else this.glow(sx,y+4,32,'#fa7829',.3);}
          if(p.effect==='wind'){c.strokeStyle='#d8e6e644';c.lineWidth=1;c.beginPath();c.moveTo(sx,y-40);c.quadraticCurveTo(sx+30,y-52,sx+50,y-43);c.stroke();}
          if(p.effect==='spring'){c.strokeStyle='#9bc36b';c.lineWidth=1.5;c.beginPath();c.moveTo(sx,y);c.quadraticCurveTo(sx-10,y-8,sx+4,y-16);c.stroke();}
          if(p.effect==='conveyor'){c.strokeStyle='#d6b274';c.lineWidth=1;c.beginPath();c.moveTo(sx,y-6);c.lineTo(sx+7,y-2);c.lineTo(sx,y+2);c.stroke();}
        }c.restore();
      }
    }
    weather(e){
      const c=this.ctx,t=this.time,mode=e.weather;if(!mode||e.environment().underground)return;c.save();
      if(mode==='rain'||mode==='storm'){c.strokeStyle='#b5d4e544';c.lineWidth=.9;for(let i=0;i<72;i++){const x=(i*101+t*210)%W,y=(i*53+t*610)%H;c.beginPath();c.moveTo(x,y);c.lineTo(x-7,y+20);c.stroke();}}
      if(mode==='snow'){for(let i=0;i<58;i++){const x=(i*131+t*28+Math.sin(t+i)*18)%W,y=(i*79+t*(18+i%9))%H;this.ellipse(x,y,1.5,1.5,'#e3f4fa99');}}
      if(mode==='spores'){for(let i=0;i<30;i++){const x=(i*177+t*13)%W,y=(i*71-t*9+H*10)%H;this.ellipse(x,y,1.6,1.6,'#b1c68866');}}
      if(mode==='embers'){c.globalCompositeOperation='screen';for(let i=0;i<36;i++){const x=(i*157+t*24+Math.sin(t*2+i)*22)%W,y=((i*91-t*(34+i%15))+H*20)%H;this.ellipse(x,y,1.3,2.6,i%2?'#ff9848aa':'#ffd88299');}}
      if(mode==='eclipse'){for(let i=0;i<24;i++){const x=(i*191+t*9)%W,y=((i*113-t*12)+H*20)%H;this.ellipse(x,y,1.4,1.4,'#cfaaff66');}}
      c.restore();
    }
    effects(e){
      const c=this.ctx;
      for(const f of e.effects){
        const alpha=clamp(f.t/f.max,0,1),progress=1-alpha,x=f.x-e.camera,y=f.y;
        c.save();c.globalAlpha=alpha;c.strokeStyle=f.color;c.fillStyle=f.color;c.lineCap='round';
        if(f.type==='charge'){const p=e.player,origin=['bow','staff'].includes(f.weapon)?Rig.muzzle(p,f.weapon,this.time):{x:p.x+p.w/2,y:p.y+p.h*.55};const cx=origin.x-e.camera,cy=origin.y,r=10+f.size*progress;this.glow(cx,cy,r*2.2,f.color,.45);c.lineWidth=1.8;c.beginPath();c.arc(cx,cy,r,-this.time*5,Math.PI*1.8-this.time*5);c.stroke();for(let i=0;i<9;i++){const angle=i*.7+this.time*3;this.ellipse(cx+Math.cos(angle)*r,cy+Math.sin(angle)*r,2,2,'#fff3dc');}}
        if(f.type==='spin'){const p=e.player,cx=p.x+p.w/2-e.camera,cy=p.y+p.h-52;c.globalCompositeOperation='lighter';for(let i=0;i<3;i++){c.lineWidth=i===0?16:3.5;c.globalAlpha=alpha*(i===0?.24:.82);c.beginPath();c.ellipse(cx,cy,f.size*(.75+i*.08),f.size*.4,this.time*8+i,0,Math.PI*1.45);c.stroke();}}
        if(f.type==='quake'){c.lineWidth=3*alpha;c.beginPath();c.ellipse(x,y,f.size*progress,10+progress*18,0,0,Math.PI*2);c.stroke();for(let i=-3;i<=3;i++){c.beginPath();c.moveTo(x+i*23,y);c.lineTo(x+i*38*(1+progress),y+15);c.lineTo(x+i*52*(1+progress),y+24);c.stroke();}}
        if(f.type==='muzzle'||f.type==='block'){this.glow(x,y,f.size*(.3+progress),f.color,.55);c.lineWidth=2.2;c.beginPath();c.arc(x,y,f.size*progress,0,Math.PI*2);c.stroke();}
        if(f.type==='shieldhit'){
          c.globalCompositeOperation='lighter';
          const r=f.size*(.45+progress*.55);
          this.glow(x,y,r*1.5,f.color,.45*alpha);
          c.lineWidth=3*alpha+.8;
          c.beginPath();
          for(let i=0;i<6;i++){const a=i*Math.PI/3+progress*.4;const hx=x+Math.cos(a)*r,hy=y+Math.sin(a)*r;if(i===0)c.moveTo(hx,hy);else c.lineTo(hx,hy);}
          c.closePath();c.stroke();
        }
        if(f.type==='runepillar'){
          c.globalCompositeOperation='lighter';
          const pillarH=155*(.35+Math.sin(Math.min(1,progress*2)*Math.PI*.5)*.65),pillarW=f.size*.42*(1-progress*.35);
          this.glow(x,y-pillarH*.45,pillarW*3.2,f.color,.52*alpha);
          const grad=c.createLinearGradient(x,y,x,y-pillarH);
          grad.addColorStop(0,'#ffffffdd');grad.addColorStop(.35,f.color);grad.addColorStop(1,'transparent');
          c.fillStyle=grad;c.fillRect(x-pillarW*.5,y-pillarH,pillarW,pillarH);
          c.lineWidth=2.2*alpha;c.beginPath();c.ellipse(x,y-2,f.size*(.4+progress*.5),9+progress*6,0,0,Math.PI*2);c.stroke();
          if(f.element==='fire')this.drawVolumetricFlame(x,y,1.15*alpha+.25,alpha,x*.07);
          else if(f.element==='lightning')this.drawFractalLightning(x,y-pillarH,x,y,Math.round(x),2.4,2,'#c8f4ff');
        }
        if(f.type==='bloodcut'){c.translate(x,y);c.scale(f.dir||1,1);c.strokeStyle='#d64251';c.lineWidth=4*alpha;c.beginPath();c.moveTo(-9,-f.size*.35);c.quadraticCurveTo(f.size*.22,0,f.size*.7,f.size*.3);c.stroke();c.lineWidth=1;c.strokeStyle='#ef6470';c.beginPath();c.moveTo(0,-f.size*.25);c.lineTo(f.size*.55,f.size*.25);c.stroke();}
        if(f.type==='electrocute'){const target=f.target;if(target){const tx=target.x+target.w/2-e.camera,ty=target.y+target.h/2;this.drawFractalLightning(tx-22,ty-target.h*.45,tx+22,ty+target.h*.4,target.id||5,1.8,2,'#a4ebff');}}
        if(f.type==='slash'){c.translate(x,y);c.scale(f.dir,1);c.rotate(f.combo===1?-.85:progress*.38);c.globalCompositeOperation='lighter';this.glow(35,0,f.size*1.1,f.color,.28);for(let layer=0;layer<3;layer++){c.strokeStyle=layer===2?'#ffffff':f.color;c.globalAlpha=alpha*(layer===0?.26:layer===1?.78:1);c.lineWidth=layer===0?(f.heavy?32:24):layer===1?(f.heavy?11:8.5):2.2;c.beginPath();c.arc(0,0,f.size*(.76+layer*.014),-1.4+progress*.85,1.25+progress*.65);c.stroke();}}
        if(f.type==='groundring'){c.lineWidth=3.2*alpha;c.beginPath();c.ellipse(x,y-2,f.size*progress,8+progress*10,0,0,Math.PI*2);c.stroke();}
        if(f.type==='sigil'){c.translate(x,y);c.rotate(progress*1.4);c.lineWidth=1.5;c.beginPath();c.arc(0,0,f.size*(.7+progress*.3),0,Math.PI*2);c.stroke();for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.moveTo(Math.cos(a)*f.size,Math.sin(a)*f.size);c.lineTo(Math.cos(a+Math.PI*2/3)*f.size,Math.sin(a+Math.PI*2/3)*f.size);c.stroke();}}
        if(f.type==='nova'){
          const radius=Math.max(8,f.size*Math.sqrt(progress));
          c.globalCompositeOperation='lighter';
          this.glow(x,y,radius*1.2,f.color,.38*alpha);
          c.lineWidth=4*alpha+1.2;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.stroke();
          if(f.element==='fire'){
            for(let i=0;i<8;i++){const a=i*Math.PI/4+progress*.7;this.drawVolumetricFlame(x+Math.cos(a)*radius*.78,y+Math.sin(a)*radius*.78,.65*alpha+.25,alpha,i*7);}
          }else if(f.element==='lightning'){
            for(let i=0;i<6;i++){const a=i*Math.PI/3+progress*1.1;this.drawFractalLightning(x,y,x+Math.cos(a)*radius,y+Math.sin(a)*radius,i*17+3,1.8*alpha+.7,1,'#a8ebff');}
          }else if(f.element==='frost'){
            for(let i=0;i<14;i++){const a=i*Math.PI/7,px=x+Math.cos(a)*radius,py=y+Math.sin(a)*radius;c.save();c.translate(px,py);c.rotate(a+Math.PI/2);c.fillStyle=i%2?'#e5faff':'#8bcde8';c.beginPath();c.moveTo(0,-19*alpha);c.lineTo(5.5*alpha,0);c.lineTo(0,9*alpha);c.lineTo(-4.5*alpha,0);c.closePath();c.fill();c.restore();}
          }else{
            for(let i=0;i<22;i++){const a=i*Math.PI*2/22;this.ellipse(x+Math.cos(a)*radius,y+Math.sin(a)*radius,2.2,2.2,f.color);}
          }
        }
        if(f.type==='burst'){for(let i=0;i<18;i++){const a=i*.9,d=f.size*progress*(.3+(i%5)*.15);this.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d+progress*30,1.2+alpha*2.2,1.2+alpha*2.2,f.color);}}
        if(f.type==='text'){c.font=(f.critical?'bold 19px':'13px')+' Georgia';c.textAlign='center';c.shadowColor='#000';c.shadowBlur=4;c.fillText(f.text,x,y-progress*36);}
        if(f.type==='bolt'){this.drawFractalLightning(x,y,f.x2-e.camera,f.y2,Math.round(f.x+f.y),f.heavy?3.2:2.2,f.heavy?3:2,f.color||'#a4ebff');}
        if(f.type==='ghost')this.hero({...e.player,x:f.x,y:f.y,dir:f.dir,invuln:0,swing:null,dashTime:.1,overdrive:0,reflexBuff:0,slam:false},e,true);
        c.restore();
      }
    }
    particles(e){const c=this.ctx,max=this.quality==='low'?190:420;let count=0;for(const p of e.particles||[]){if(count++>max)break;const x=p.x-e.camera,y=p.y;if(x<-30||x>W+30||y-e.cameraY<-30||y-e.cameraY>H+30)continue;c.save();c.globalAlpha=Math.max(0,p.t/p.max);if(p.kind==='dust'||p.kind==='smoke')c.globalAlpha*=.28;c.strokeStyle=p.color;c.fillStyle=p.color;c.lineWidth=p.size*.65;if(p.kind==='spark'){c.globalCompositeOperation='lighter';c.beginPath();c.moveTo(x,y);c.lineTo(x-p.vx*.032,y-p.vy*.032);c.stroke();}else if(p.kind==='blood'){c.translate(x,y);c.rotate(Math.atan2(p.vy,p.vx));this.ellipse(0,0,p.size*1.5,p.size*.55,p.color);}else if(p.kind==='bloodstain'){this.ellipse(x,y,p.size*3,p.size*.6,p.color);}else if(p.kind==='ice'||p.kind==='debris'){c.translate(x,y);c.rotate(p.vx*.1+p.t*3);c.beginPath();c.moveTo(0,-p.size*2);c.lineTo(p.size,0);c.lineTo(0,p.size);c.lineTo(-p.size*.7,0);c.fill();}else if(p.kind==='splash'){this.ellipse(x,y,p.size*.6,p.size*1.3,p.color);}else if(p.kind==='ember'){c.globalCompositeOperation='lighter';this.ellipse(x,y,p.size*.65,p.size*1.5,p.color);}else this.ellipse(x,y,p.size*2,p.size,p.color);c.restore();}}
    fields(e){
      const c=this.ctx;
      for(const f of e.fields||[]){
        const fx=f.x-e.camera;if(fx<-f.radius-40||fx>W+f.radius+40)continue;
        c.save();const alpha=Math.min(1,f.t);
        if(f.element==='fire'){
          this.glow(fx,f.y+12,f.radius*1.25,'#ff6818',.34*alpha);
          for(let i=-2;i<=2;i++)this.drawVolumetricFlame(fx+i*f.radius*.34,f.y+24,(.58-Math.abs(i)*.09)*alpha+.2,alpha,i*11+f.x*.05);
        }else{
          c.globalAlpha=alpha*.18;const g=c.createRadialGradient(fx,f.y,10,fx,f.y,f.radius);g.addColorStop(0,f.color);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(fx-f.radius,f.y-f.radius,f.radius*2,f.radius*2);
          c.globalAlpha=alpha*.38;c.strokeStyle=f.color;c.lineWidth=1.5;c.beginPath();c.ellipse(fx,f.y+35,f.radius,26,0,0,Math.PI*2);c.stroke();
          for(let i=0;i<14;i++){const angle=i*2.4+this.time*.7,r=f.radius*(.3+(i%4)*.16);this.ellipse(fx+Math.cos(angle)*r,f.y+Math.sin(angle)*r*.38,7+(i%3)*5,9+(i%4)*4,f.color);}
        }
        c.restore();
      }
    }
    minimap(e){
      if(e.status==='menu')return;
      const c=this.ctx,x=20,y=H-79,w=195,h=54;c.save();
      c.fillStyle='#071018a6';c.fillRect(x-7,y-8,w+14,h+23);c.strokeStyle='#bba27866';c.strokeRect(x-7,y-8,w+14,h+23);
      const sx=w/e.width,sy=h/e.height;
      for(const p of e.platforms){if(p.disabled)continue;c.strokeStyle=p.underground?'#5ae0b888':p.ground?'#a3b2a477':'#8acdb566';c.lineWidth=p.ground?2:1;c.beginPath();c.moveTo(x+p.x*sx,y+p.y*sy);c.lineTo(x+(p.x+p.w)*sx,y+(p.y2??p.y)*sy);c.stroke();}
      for(const pass of e.passages||[])this.ellipse(x+pass.x*sx,y+pass.y*sy,2.5,2.5,'#5ae0b8');
      for(const pz of e.puzzles||[])if(pz.vault)this.ellipse(x+pz.vault.x*sx,y+pz.vault.y*sy,2.5,2.5,pz.vault.opened?'#667':'#ffd86e');
      for(const s of e.shrines||[])this.ellipse(x+s.x*sx,y+s.y*sy,2,2,s.used?'#687e77':'#76e1c0');
      this.ellipse(x+e.checkpoint.x*sx,y+e.checkpoint.y*sy,3,3,e.cleared?'#ffe6aa':'#6b8d83');
      this.ellipse(x+(e.player.x+e.player.w/2)*sx,y+(e.player.y+e.player.h)*sy,3.2,3.2,'#ffedc8');
      c.fillStyle='#c8c1a3';c.font='8px Georgia';c.textAlign='left';
      c.fillText(e.mode==='horde'?'ARENA · '+Math.round(e.score)+' PONTOS':(e.player.y>1180?'SUBTERRÂNEO · ':'MAPA · ')+(e.puzzlesSolved||0)+' ENIGMAS',x,y+h+10);
      c.restore();
    }
    draw(e,time,shake=0){
      this.time=time;const c=this.ctx;c.setTransform(this.scale,0,0,this.scale,0,0);c.imageSmoothingEnabled=true;c.save();if(shake>.3)c.translate(Math.sin(time*101)*shake,Math.cos(time*91)*shake*.6);this.worldWidth=e.width;
      const env=e.environment();
      this.background(e.biome,e.camera,e.cameraY||0,e.stage,env.background);
      c.save();c.translate(0,-(e.cameraY||0));
      this.decorations(e);this.platforms(e);this.terrainEffects(e);this.passages(e);this.puzzles(e);this.fields(e);this.telegraphs(e);this.breakables(e);
      for(const station of e.shrines||[])if(Math.abs(station.x-e.camera-W/2)<W)this.gate(e,false,station);this.gate(e,e.status==='menu');
      for(const relic of e.relics||[])if(!relic.disabled&&!relic.taken&&Math.abs(relic.x-e.camera-W/2)<W){const x=relic.x-e.camera,y=relic.y+Math.sin(time*3+relic.x)*4;this.glow(x,y,45,'#f5d48a',.35);c.save();c.translate(x,y);c.rotate(time*.4);c.fillStyle='#ffe2a3';c.beginPath();c.moveTo(0,-8);c.lineTo(6,0);c.lineTo(0,8);c.lineTo(-6,0);c.closePath();c.fill();c.restore();}
      for(const portal of e.portals||[]){const x=portal.x-e.camera,y=portal.y-35;this.glow(x,y,70,'#bf89df',.4);c.strokeStyle='#d5c1f1';c.lineWidth=2;c.beginPath();c.ellipse(x,y,20+Math.sin(time*14)*3,43,0,0,Math.PI*2);c.stroke();}
      // Hazards: real sky-to-ground fractal lightning strike OR volumetric fire pillar eruption!
      for(const h of e.hazards){
        const x=h.x-e.camera,y=h.y,ember=h.kind==='emberblast';
        if(h.active){
          if(ember){
            this.drawVolumetricFlame(x,y,1.95,1,h.x*.1);
            this.glow(x,y-45,140,'#ff6a22',.58);
          }else{
            this.drawFractalLightning(x+(Math.sin(h.x)*.5)*30,Math.max(0,(e.cameraY||0)-20),x,y,Math.round(h.x),3.6,3,'#a8ecff');
            this.glow(x,y-18,125,'#8ee0ff',.62);
            c.save();c.globalCompositeOperation='lighter';c.strokeStyle='#d8f7ff';c.lineWidth=3;c.beginPath();c.ellipse(x,y-4,44,10,0,0,Math.PI*2);c.stroke();c.restore();
          }
        }else{
          const prog=clamp(1-h.t/Math.max(.01,h.max||1),0,1);
          this.glow(x,y,ember?75:65,ember?'#ff7838':'#98dcff',.38);
          c.strokeStyle=ember?'#ff9860':'#b8ecff';c.lineWidth=2.2;c.beginPath();c.ellipse(x,y-2,ember?48:36,8,0,0,Math.PI*2);c.stroke();
          c.fillStyle=ember?'#ff7a3b44':'#94dcff44';c.beginPath();c.ellipse(x,y-2,(ember?48:36)*prog,8*prog,0,0,Math.PI*2);c.fill();
        }
      }
      this.orbs(e);
      for(const enemy of e.enemies)this.enemy(enemy,e);this.hero(e.player,e);
      // Projectiles with volumetric fireballs & crackling lightning orbs
      for(const s of e.projectiles){
        for(let i=0;i<(s.trail||[]).length;i++){const point=s.trail[i];c.save();c.globalAlpha=(1-i/s.trail.length)*.35;this.ellipse(point.x-e.camera,point.y,s.kind==='wave'?10:3.5,s.kind==='wave'?4:2.5,s.color);c.restore();}
        const x=s.x-e.camera,y=s.y;c.save();c.translate(x,y);
        if(s.kind==='slashWave'){
          const dir=s.vx>=0?1:-1;
          c.scale(dir,1);
          c.globalCompositeOperation='lighter';
          this.glow(4,0,58,s.color,.55);
          c.strokeStyle=s.color;c.lineWidth=11;c.globalAlpha=.38;
          c.beginPath();c.arc(-14,0,34,-1.08,1.08);c.stroke();
          c.lineWidth=5;c.globalAlpha=.92;
          c.beginPath();c.arc(-12,0,34,-1.02,1.02);c.stroke();
          c.strokeStyle='#ffffff';c.lineWidth=2.2;c.globalAlpha=1;
          c.beginPath();c.arc(-10,0,34,-.92,.92);c.stroke();
        }else if(['bow','chargedArrow','enemyArrow'].includes(s.kind)){
          if(s.kind==='chargedArrow'){this.glow(0,0,50,s.color,.65);c.strokeStyle=s.color;c.lineWidth=5;c.beginPath();c.moveTo(-40,0);c.lineTo(12,0);c.stroke();}
          c.rotate(Math.atan2(s.vy,s.vx));c.strokeStyle='#e2dec8';c.lineWidth=1.8;c.beginPath();c.moveTo(-17,0);c.lineTo(13,0);c.stroke();c.fillStyle=s.color;c.beginPath();c.moveTo(20,0);c.lineTo(10,-4);c.lineTo(10,4);c.closePath();c.fill();this.glow(12,0,18,s.color,.28);
        }else if(s.kind==='web'){c.strokeStyle='#d7dfc8';c.lineWidth=1;for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*13,Math.sin(a)*13);c.stroke();}c.beginPath();c.arc(0,0,8,0,Math.PI*2);c.stroke();}
        else if(s.kind==='fireball'||s.element==='fire'){
          c.restore();this.drawVolumetricFlame(x,y+8,s.kind==='superOrb'?1.15:.62,1,s.x*.1);c.save();
        }else if(s.element==='lightning'||s.damageKind==='lightning'){
          c.restore();this.glow(x,y,s.kind==='superOrb'?70:36,'#9ee8ff',.65);this.drawFractalLightning(x-16,y-10,x+16,y+10,Math.round(s.x),1.5,1,'#b8f0ff');c.save();
        }else{
          if(s.kind==='superOrb'){c.rotate(this.time*3);c.strokeStyle=s.color;c.lineWidth=2;c.beginPath();c.ellipse(0,0,24,16,0,0,Math.PI*2);c.stroke();for(let i=0;i<5;i++)this.ellipse(Math.cos(i*1.26)*19,Math.sin(i*1.26)*19,3,6,s.color);}
          this.glow(0,0,s.kind==='superOrb'?65:s.kind==='wave'?48:30,s.color,.62);this.ellipse(0,0,s.kind==='superOrb'?16:s.kind==='wave'?18:6.5,s.kind==='superOrb'?16:s.kind==='wave'?10:6.5,s.color);this.ellipse(0,0,2.5,2.5,'#fff6de');
        }
        c.restore();
      }
      this.effects(e);this.particles(e);c.restore();this.foreground(e);
      if(e.player?.overdrive>0){
        const edge=c.createRadialGradient(W/2,H*.5,H*.38,W/2,H*.5,W*.62);edge.addColorStop(0,'transparent');edge.addColorStop(1,`rgba(255,148,66,${.22+Math.sin(time*8)*.06})`);c.fillStyle=edge;c.fillRect(0,0,W,H);
      }
      // Deep cavern dynamic lantern-light vignette when exploring underground!
      if(env.underground){
        const hx=e.player.x-e.camera+e.player.w/2,hy=e.player.y-(e.cameraY||0)+e.player.h*.45;
        const dark=c.createRadialGradient(hx,hy,130,hx,hy,560);
        dark.addColorStop(0,'rgba(8,14,18,0)');dark.addColorStop(.65,'rgba(6,10,16,0.42)');dark.addColorStop(1,'rgba(3,5,10,0.82)');
        c.fillStyle=dark;c.fillRect(0,0,W,H);
      }else{
        const vignette=c.createRadialGradient(W/2,H*.5,H*.35,W/2,H*.5,W*.68);vignette.addColorStop(0,'transparent');vignette.addColorStop(1,'#03070c80');c.fillStyle=vignette;c.fillRect(0,0,W,H);
      }
      this.weather(e);this.minimap(e);c.restore();
    }

  }
  root.AbyssRenderer=Renderer;
})(typeof globalThis!=='undefined'?globalThis:this);
