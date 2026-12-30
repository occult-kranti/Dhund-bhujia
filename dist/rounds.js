// In bowl coordinates the lip is just under 500 units from the centre.
export const shapes = {
  curl: [[-71,-11],[-61,12],[-42,25],[-22,23],[0,2],[22,-22],[45,-25],[62,-14],[71,8]],
  hook: [[-58,-19],[-36,-16],[-5,-22],[25,-26],[48,-18],[56,6],[46,29],[24,37],[5,30],[-1,14]],
  loop: [[-66,-19],[-36,-17],[-10,-5],[20,27],[14,45],[-9,44],[-21,29],[-16,7],[11,-17],[35,-25],[63,-17]],
  wave: [[-71,19],[-60,-17],[-40,-30],[-23,-22],[0,14],[21,-18],[43,-29],[62,-18],[70,17]],
  spiral: [[-31,-43],[4,-51],[39,-39],[55,-13],[50,19],[25,42],[-10,50],[-40,35],[-49,10],[-38,-11],[-17,-17],[5,-11],[11,4]],
  heart: [[-5,-52],[-26,-31],[-51,1],[-52,25],[-37,42],[-15,42],[0,24],[19,42],[40,40],[53,20],[48,-3],[28,-28],[8,-49]],
};
export const levels = [
//       shape, pieces, seconds, hints, path scale, impostors
  ['curl',3,60,3,1.06,0], ['hook',3,55,2,1,1], ['spiral',4,55,2,1,2],
  ['wave',4,50,2,.99,3], ['loop',4,45,2,.96,4], ['heart',5,50,2,.93,5],
  ['hook',4,38,1,.90,6], ['curl',5,44,1,.88,6], ['wave',5,39,1,.87,7],
  ['spiral',6,43,1,.85,8], ['loop',6,40,1,.85,9], ['heart',7,45,1,.84,10]
].map(([shape,count,time,hints,scale,impostors],i)=>({shape,count,time:Math.round((time+48+count*6)/5)*5,hints,scale,impostors,index:i,
  // Calibrate the reference and real collision tube independently of length.
  // Meet the original late-round settings at level eight.
  width:+(i<7 ? 1.42-.107*i/7 : 1.65-.53*i/11).toFixed(3),
  brightness:+(i<7 ? .69+.062*i/7 : .58+.27*i/11).toFixed(3),
  reveal:[.856,.806,.764,.733][i] ?? +(.97-.75*i/11).toFixed(3)
}));

export function random(seed) {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
