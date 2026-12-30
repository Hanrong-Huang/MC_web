import * as THREE from 'three';
import { m } from '../../i18n';
import { Level, type Air, type Part } from '../run/Level';
export class City extends Level {
  readonly parts: Part[] = [{ name: m('The Broken Bridge'), camp: 'start' }];
  readonly air: Air = {
    fog: new THREE.Color(0.32, 0.14, 0.09), top: new THREE.Color(0.06, 0.05, 0.14), low: new THREE.Color(0.75, 0.3, 0.1),
    ambient: new THREE.Color(0.16, 0.12, 0.13), sky: new THREE.Color(0.34, 0.22, 0.2),
    key: new THREE.Color(0, 0, 0), dir: new THREE.Vector3(0, 1, 0), near: 40, far: 130,
  };
  begin(): void { /* */ }
  update(): void { /* */ }
  dispose(): void { /* */ }
}
