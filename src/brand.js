const marks = {
  qr: '<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM21 15v3m-6 3h6"/>',
  bow: '<path d="M9 10 4 6.8Q2 6 2 8.7v6.1Q2 17 4 16l5-3m6-3 5-3.2q2-.8 2 2v6.1q0 2.2-2 1.1l-5-3M10 14l-2.7 5.8m6.6-5.8 2.8 5.8"/><circle cx="12" cy="11.4" r="3"/>',
  turn: '<path d="M5.7 7.5C3.5 8.6 2 10.1 2 12c0 3.3 4.5 6 10 6s10-2.7 10-6-4.5-6-10-6H9m3-3L9 6l3 3"/>',
  adjust: '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
  fizz: '<path d="M3 12h7M4 8h3M4 16h3"/><circle cx="15" cy="12" r="3.1"/><circle cx="20" cy="6" r="1"/>',
  fan: '<path d="M3 12h5m2-2 6-6m-4 8h8m-10 2 6 6"/><circle cx="5" cy="12" r="2"/>',
  jet: '<path d="M2 10h10l-4 4h14M4 15h1M19 9l1-3"/>',
  bolt: '<path d="m14 2-10 12h7l-1 8 10-12h-7z" stroke-linejoin="round"/>',
  help: '<circle cx="12" cy="12" r="9.3"/><path d="M9.2 9a2.8 2.8 0 1 1 4.7 2.1c-1.1.8-1.9 1.1-1.9 2.6m0 3h.01"/>',
  sound: '<path d="M11 4 6 9H3v6h3l5 5zM15 8a5 5 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>',
  muted: '<path d="M11 4 6 9H3v6h3l5 5zM16 9l6 6m0-6-6 6"/>',
  full: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  pad: '<path d="M7 6c-3 .2-4 2.8-4.7 6.3-.8 3.4-1.2 6.7 1 6.9 1.7.2 3.5-1.8 4.9-3.4h7.6c1.4 1.6 3.2 3.6 4.9 3.4 2.2-.2 1.8-3.5 1-6.9C21 8.8 20 6.2 17 6c-2.5-.2-3.2.6-5 .6S9.5 5.8 7 6Z"/><path d="M7.5 9.1v4.2m-2.1-2.1h4.2m5.3.9h.16m2.74-2.16h.16"/>',
  friends: '<circle cx="8.5" cy="8" r="3.4"/><path d="M2 19c0-3.4 2.7-5.6 6.5-5.6S15 15.6 15 19zM15 5c4.7-.2 4.9 6.4.3 6.3m2.3 2.6c2.5.7 4.3 2.3 4.4 5.1h-3.5"/>',
  pin: '<path d="M19.4 9.5C19.4 14 12 21 12 21S4.6 14 4.6 9.5a7.4 7.4 0 1 1 14.8 0Z"/><circle cx="12" cy="9.5" r="2.4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  bomb: '<circle cx="10" cy="14" r="7"/><path d="m13 7 2-3 3 2-2 3m2-6 1-1m2 4 1-1M6 13l1-2"/>',
  jump: '<path d="M5 13 12 5l7 8m-7-8v13M5 21h14"/>',
  drop: '<path d="M19 14a7 7 0 1 1-14 0c0-3 4-8 7-12 3 4 7 9 7 12Zm-10 1c.3 1.3 1 2 2.4 2.4"/>',
  aim: '<circle cx="12" cy="12" r="7"/><path d="M12 1v5m11 6h-5M12 23v-5M1 12h5"/><circle cx="12" cy="12" r="1.25"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>'
};
export function icon(name) {
  return '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24">' + marks[name] + '</svg>';
}
export function drawIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
}

// A two-colour sticker with individually tilted letters. Render at 2x to keep the outline smooth.
export async function drawLogo(canvas) {
  await document.fonts.load('1000 200px Nunito');
  const g = canvas.getContext('2d');
  g.setTransform(2,0,0,2,0,0);
  g.clearRect(0,0,576,310);
  g.translate(283,148);
  g.rotate(-.085);
  g.textAlign='center';
  g.textBaseline='alphabetic';
  g.lineJoin='round';
  const navy='#123454', paper='#fffdf2';
  function line(word, size, y, width, colors, angles) {
    const [shine,light,base,depth]=colors;
    g.font='1000 '+size+'px Nunito, sans-serif';
    const widths = [...word].map(c => g.measureText(c).width);
    const spacing = -size*.027;
    const total = widths.reduce((a,b)=>a+b,0)+spacing*(word.length-1);
    const scaleX = width/total;
    let x = -total/2;
    const letters = widths.map((w,i)=>{
      const pos=x+w/2;
      x+=w+spacing;
      return [word[i],pos,angles[i]||0,w];
    });
    g.save();
    g.scale(scaleX,1);
    for (const [stroke, dy, color] of [[27,6,navy],[25,-1,navy],[19,-1,paper],[9,3,navy],[8,-1,navy],[2,-1,depth]]) {
      for (const [letter,cx,angle] of letters) {
        g.save();g.translate(cx, y+dy);g.rotate(angle);
        g.lineWidth=stroke;g.strokeStyle=color;
        g.strokeText(letter,0,0);
        g.restore();
      }
    }
    // A tight bright bevel on the upper edge and a deeper row of colour
    // underneath give each letter the finish of a moulded candy.
    const layer=document.createElement('canvas');
    layer.width=canvas.width;layer.height=canvas.height;
    const a=layer.getContext('2d');
    a.font=g.font;a.textAlign='center';a.textBaseline='alphabetic';
    for (const [letter,cx,angle,w] of letters) {
      g.save();g.translate(cx,y-1);g.rotate(angle);
      g.fillStyle=depth;g.fillText(letter,0,0);
      a.setTransform(g.getTransform());
      const grad=a.createLinearGradient(0,-size*.747,0,0);
      grad.addColorStop(0,shine);grad.addColorStop(.27,light);
      grad.addColorStop(.55,base);grad.addColorStop(.88,base);grad.addColorStop(1,light);
      a.fillStyle=grad;a.fillText(letter,0,-4);
      a.save();
      a.globalCompositeOperation='source-atop';
      a.fillStyle='#fff7f236';a.beginPath();
      a.ellipse(0,-size*.68,w*.62,size*.192,-.094,0,Math.PI*2);a.fill();
      a.fillStyle='#ffffffd6';a.beginPath();
      a.ellipse(-w*(letter==='A'?.047:.146),-size*.631,w*.116,size*.024,-.35,0,Math.PI*2);
      a.fill();
      if(w>60){
        a.fillStyle='#ffffffb3';a.beginPath();a.arc(-w*.27,-size*.573,2.36,0,Math.PI*2);a.fill();
        a.fillStyle='#ffffff40';
        for(const [dx,dy,r] of [[.226,.165,3.6],[.259,.222,1.6],[-.286,.279,2.0]]) {
          a.beginPath();a.arc(w*dx,-size*dy,r,0,Math.PI*2);a.fill();
        }
      }
      a.restore();
      g.restore();
    }
    g.save();g.resetTransform();g.drawImage(layer,0,0);g.restore();
    g.restore();
  }
  function star(x,y,r,angle) {
    g.save();g.translate(x,y);g.rotate(angle);
    g.beginPath();
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5, l=i%2?r*.51:r;
      g.lineTo(l*Math.sin(a),-l*Math.cos(a));
    }
    g.closePath();
    g.lineWidth=7;g.strokeStyle=navy;g.stroke();
    g.lineWidth=3.5;g.strokeStyle=paper;g.stroke();
    g.fillStyle='#ffcf38';g.fill();
    g.restore();
  }
  function drop(x,y,scale,angle,color) {
    g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);
    g.beginPath();g.moveTo(0,20);g.bezierCurveTo(-5,8,-14,-3,-11,-11);
    g.bezierCurveTo(-9,-22,9,-22,11,-11);g.bezierCurveTo(14,-3,5,8,0,20);
    for (const [w,c] of [[10,navy],[5,paper]]){g.strokeStyle=c;g.lineWidth=w;g.stroke();}
    g.fillStyle=color;g.fill();
    g.fillStyle=paper;g.beginPath();g.ellipse(-4,-10,2.35,4,.63,0,Math.PI*2);g.fill();g.restore();
  }
  drop(-209,-81,.83,-.65,'#28e0cc');
  drop(-236,-53,.55,-1.06,'#ffdb54');
  drop(208,-67,.95,.70,'#ff6a91');
  drop(235,-41,.53,1.25,'#24d7ca');
  line('SODA',141,-14,364,['#d8ffe8','#59f3ce','#00ccc4','#007d97'],[-.07,.07,-.04,.09]);
  line('SPLASH!',124,80,477,['#ffe3c4','#ff91aa','#ff497b','#ba235d'],[-.12,-.055,.03,-.04,.075,.01,.08]);
  star(223,-102,12,-.15);
  g.save();g.translate(0,118);g.rotate(.026);
  g.beginPath();g.roundRect(-121,-16,242,35,18);
  g.lineWidth=5;g.strokeStyle=navy;g.stroke();g.fillStyle='#ffe46b';g.fill();
  for(const x of [-108,108]) {
    g.beginPath();g.arc(x,1.2,3.15,0,Math.PI*2);g.fillStyle=navy;g.fill();
  }
  g.font='1000 20px Nunito,"Yu Gothic UI",system-ui,sans-serif';
  g.lineWidth=.76;g.strokeStyle=navy;g.fillStyle=navy;
  const jp='ソーダスプラッシュ！';
  g.letterSpacing='1.3px';g.strokeText(jp,0,8);g.fillText(jp,0,8);g.restore();
}
