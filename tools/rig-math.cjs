// Offline rig and PSA math. Keep the existing Three path for normal builds.
// The optional full-detail build uses the same pinned Babylon as the viewer.
// The adapter exposes only the in-place operations used by these two tools.
function babylonMath(B){
  if(B.Engine.Version!=="9.40.0")throw Error("Expected Babylon.js 9.40.0");
  class Vector3 extends B.Vector3{
    clone(){return new Vector3(this.x,this.y,this.z);}
    sub(v){return this.subtractInPlace(v);}
    add(v){return this.addInPlace(v);}
    angleTo(v){
      const denom=this.length()*v.length();
      if(denom===0)return Math.PI/2;
      return Math.acos(Math.min(1,Math.max(-1,B.Vector3.Dot(this,v)/denom)));
    }
    applyQuaternion(q){return this.rotateByQuaternionToRef(q,this);}
    multiplyScalar(s){return this.scaleInPlace(s);}
    lengthSq(){return this.lengthSquared();}
    setFromMatrixPosition(m){return this.copyFrom(m.value.getTranslation());}
    setScalar(s){return this.setAll(s);}
    toArray(){return this.asArray();}
  }
  class Quaternion extends B.Quaternion{
    conjugate(){return this.conjugateInPlace();}
    premultiply(q){q.multiplyToRef(this,this);return this;}
    lengthSq(){return this.lengthSquared();}
    setFromUnitVectors(a,b){B.Quaternion.FromUnitVectorsToRef(a,b,this);return this;}
  }
  // Babylon uses row vectors. Reverse matrix multiplication at the boundary.
  class Matrix4{
    compose(p,q,s){this.value=B.Matrix.Compose(s,q,p);return this;}
    premultiply(m){this.value=this.value.multiply(m.value);return this;}
    multiply(m){this.value=m.value.multiply(this.value);return this;}
    makeTranslation(...p){this.value=B.Matrix.Translation(...p);return this;}
    makeRotationFromQuaternion(q){return this.compose(B.Vector3.Zero(),q,B.Vector3.One());}
    scale(s){this.value=B.Matrix.Scaling(s.x,s.y,s.z).multiply(this.value);return this;}
    toArray(){return Array.from(this.value.asArray());}
  }
  return {Vector3,Quaternion,Matrix4};
}
let math;
function load(){
  return math ||= process.env.DESK_FULL_GEOMETRY==="1"?
    babylonMath(require("../.runtime/babylon.js")):require("three");
}
module.exports={load,babylonMath};
