// One decoded track per page. The host's game clock is the playhead, even
// for late loads and guest tabs returning from the background.
const track=new URL('../assets/breakwater.mp3',import.meta.url);
export class BattleMusic {
  constructor(){
    this.volume=.65;
    this.voice=null;
    this.loading=null;
    this.buffer=null;
  }

  prepare(context) {
    if(!this.volume||this.loading||this.buffer)return;
    // Decoding in the lobby doesn't need an audible context or a click.
    // A live context can take over in browsers without an offline decoder.
    if(!context){
      try{context=new OfflineAudioContext(2,1,48000);}catch{return;}
    }
    this.loading=fetch(track).then(res=>{
      if(!res.ok)throw Error('BGM '+res.status);
      return res.arrayBuffer();
    }).then(bytes=>context.decodeAudioData(bytes)).then(buffer=>{this.buffer=buffer;})
      .catch(()=>{ /* A failed music download should never stop a match. */ })
      .finally(()=>{this.loading=null;});
  }

  stop() {
    const v=this.voice;
    if(!v)return;
    this.voice=null;
    const now=v.source.context.currentTime;
    v.gain.gain.setTargetAtTime(0,now,.012);
    v.source.stop(now+.065);
  }

  update(context,bus,clock,diving,menu=false) {
    if(!context||context.state!=='running'||!this.buffer||!this.volume||clock<0||clock>=this.buffer.duration){
      this.stop();return;
    }
    const now=context.currentTime;
    // Ignore ordinary network jitter. Correct long stalls and suspended tabs.
    if(this.voice&&Math.abs(now-this.voice.zero-clock)>.38)this.stop();
    if(!this.voice){
      const source=context.createBufferSource();
      const gain=context.createGain(),filter=context.createBiquadFilter();
      source.buffer=this.buffer;
      filter.type='lowpass';
      filter.Q.value=-3;
      filter.frequency.value=19500;
      gain.gain.value=0;
      source.connect(filter).connect(gain).connect(bus);
      source.onended=()=>{
        source.disconnect();filter.disconnect();gain.disconnect();
        if(this.voice?.source===source)this.voice=null;
      };
      source.start(now,clock);
      this.voice={source,gain,filter,zero:now-clock};
    }
    const v=this.voice;
    // Roll off the treble underwater and leave headroom for the hit sounds.
    const hz=diving?1100:19500;
    const target=this.volume*.24*(diving?.85:1)*(menu?.38:1);
    if(v.hz!==hz){
      v.hz=hz;
      v.filter.frequency.setTargetAtTime(hz,now,diving?.063:.033);
    }
    if(v.level!==target){
      v.gain.gain.setTargetAtTime(target,now,v.level==null?.006:.052);
      v.level=target;
    }
  }
}
