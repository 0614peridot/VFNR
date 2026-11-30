import * as THREE from 'three';
export function isVisible(o){for(let n=o;n;n=n.parent)if(!n.visible)return false;return true;}
export function createWalker(camera, meshes){
  const height=1.65, step=.32, radius=.20, ray=new THREE.Raycaster();
  const down=new THREE.Vector3(0,-1,0),normal=new THREE.Vector3(),probe=new THREE.Vector3();
  const worldNormal=new THREE.Matrix3();
  const solid=()=>meshes.filter(o=>isVisible(o)&&!o.userData.nonSolid);
  let lastSafe=null;
  function floorAt(position,maxDrop=.5){
    probe.copy(position);probe.y=position.y-height+step;
    ray.set(probe,down);ray.near=0;ray.far=maxDrop+step;
    for(const hit of ray.intersectObjects(solid(),false)){
      if(!hit.face)continue;
      worldNormal.getNormalMatrix(hit.object.matrixWorld);normal.copy(hit.face.normal).applyMatrix3(worldNormal).normalize();
      // Only actual upward-facing surfaces support walking: no water, undersides,
      // vertical walls or invisible guidance geometry.
      if(normal.y>.65)return hit.point.y;
    }return null;
  }
  function settle(){
    let best=null;
    for(let r=0;r<=3 && !best;r+=.5){
      const count=r?16:1;
      for(let i=0;i<count;i++){
        const p=camera.position.clone().add(new THREE.Vector3(Math.cos(i/count*Math.PI*2)*r,0,Math.sin(i/count*Math.PI*2)*r));
        const y=floorAt(p,3);if(y!==null){p.y=y+height;best=p;break;}
      }
    }
    if(best){camera.position.copy(best);lastSafe=best.clone();return true;}
    if(lastSafe)camera.position.copy(lastSafe);return false;
  }
  function attempt(vector){
    const distance=vector.length();if(!distance)return;
    const direction=vector.clone().normalize(),candidate=camera.position.clone().add(vector);
    const floor=floorAt(candidate,.45);if(floor===null)return;
    // Sample center and both shoulders at shin, waist and head height. Raised
    // shins permit stairs up to step height while resisting walls and fixtures.
    const side=new THREE.Vector3(-direction.z,0,direction.x);
    const objects=solid();
    for(const dy of [.4,.95,1.5])for(const offset of [-radius,0,radius]){
      const origin=camera.position.clone().addScaledVector(side,offset);origin.y=camera.position.y-height+dy;
      ray.set(origin,direction);ray.far=distance+radius;ray.near=0;
      if(ray.intersectObjects(objects,false).length)return;
    }
    camera.position.copy(candidate);camera.position.y=floor+height;lastSafe=camera.position.clone();
  }
  return {settle,move(vector){
    // Separate axes allow sliding along a wall rather than sticking to it.
    attempt(new THREE.Vector3(vector.x,0,0));attempt(new THREE.Vector3(0,0,vector.z));
    const y=floorAt(camera.position,.45);if(y!==null)camera.position.y=y+height;
    else if(lastSafe)camera.position.copy(lastSafe);
  }};
}
export function setupDoors(room,scene,meshes){
  const doors=[], roots=[];
  room.traverse(o=>{if(/^BP_DoorOpen\d+$/.test(o.name)||/^door\d+(?:-pivotleft\d*)?$/.test(o.name))roots.push(o);});
  for(const root of roots.filter(o=>{for(let p=o.parent;p;p=p.parent)if(roots.includes(p))return false;return true;})){
    const pivot=new THREE.Group();pivot.name='DoorHinge_'+root.name;
    const p=root.getWorldPosition(new THREE.Vector3());pivot.position.copy(p);scene.add(pivot);
    const leaves=[];root.traverse(o=>{if(o.isMesh)leaves.push(o);});
    const moving=[];
    // Some exported static doors include fixed frames as material groups. Split
    // only their existing geometry; leave the actual frame attached to the room.
    for(const original of leaves){
      const materials=Array.isArray(original.material)?original.material:[original.material];
      const groups=original.geometry.groups.length?original.geometry.groups:[{start:0,count:original.geometry.index?.count||original.geometry.attributes.position.count,materialIndex:0}];
      const replacements=[];
      for(const group of groups){
        const material=materials[group.materialIndex||0];if(!material)continue;
        const geometry=original.geometry.clone();geometry.clearGroups();geometry.setDrawRange(group.start,group.count);
        const mesh=new THREE.Mesh(geometry,material);mesh.name='DoorPart_'+root.name;mesh.applyMatrix4(original.matrixWorld);scene.add(mesh);
        const fixed=!/^BP_/.test(root.name)&&/MI_door_Base_Frame/i.test(material.name);
        if(fixed){mesh.userData.doorFrame=true;}
        else{pivot.attach(mesh);moving.push(mesh);mesh.userData.doorPivot=pivot;}
        replacements.push(mesh);
      }
      original.visible=false;meshes.push(...replacements);
    }
    // Match separately exported knobs with their leaf by original world origin.
    const knobs=[];room.traverse(o=>{if(/^doorKnobs\d+$/.test(o.name)&&o.getWorldPosition(new THREE.Vector3()).distanceTo(p)<.12)knobs.push(o);});
    for(const knob of knobs){pivot.attach(knob);knob.traverse(o=>{if(o.isMesh){o.userData.doorPivot=pivot;moving.push(o);}});}
    const door={pivot,moving,target:0,angle:0};doors.push(door);pivot.userData.door=door;
  }
  const ray=new THREE.Raycaster();
  function aimed(camera){
    camera.updateMatrixWorld(true);ray.setFromCamera(new THREE.Vector2(),camera);ray.far=2.5;
    const hit=ray.intersectObjects(meshes.filter(isVisible),false)[0];return hit?.object.userData.doorPivot?.userData.door||null;
  }
  return {doors,aimed,toggle(camera){const d=aimed(camera);if(!d)return false;d.target=d.target?0:Math.PI/2;return true;},update(dt){
    for(const d of doors){d.angle=THREE.MathUtils.damp(d.angle,d.target,12,dt);d.pivot.rotation.y=d.angle;d.pivot.updateMatrixWorld(true);}
  }};
}
