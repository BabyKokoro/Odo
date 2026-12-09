export async function scanQr(video: HTMLVideoElement, onCode: (code: string)=>void, signal: AbortSignal) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera');
  const {default:decode}=await import('jsqr');
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  const stop=()=>stream.getTracks().forEach(track=>track.stop());
  if (signal.aborted) {
    stop();
    return;
  }
  signal.addEventListener('abort',stop,{once:true});
  video.srcObject=stream;
  try { await video.play(); }
  catch (error) { stop(); throw error; }
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if (!context) { stop(); throw new Error('camera'); }
  let last=0;
  function frame(now: number) {
    if (signal.aborted) return;
    if (video.videoWidth && now-last>140) {
      last=now;
      canvas.width=Math.min(video.videoWidth,640);
      canvas.height=Math.round(video.videoHeight*canvas.width/video.videoWidth);
      context!.drawImage(video,0,0,canvas.width,canvas.height);
      const pixels=context!.getImageData(0,0,canvas.width,canvas.height);
      const found=decode(pixels.data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'});
      if (found) {
        stop();
        onCode(found.data);
        return;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
