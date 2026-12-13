// DynoForce StatePacketParser contract: minimum 20 bytes, float32 at offset 4 LE.
// The event UI uses the opposite sign of the firmware's force convention.
export function parseGripForce(data){
  if(!data||data.byteLength<20)return null;
  const value=-data.getFloat32(4,true);
  return Number.isFinite(value)&&Math.abs(value)<=1000?value:null;
}
