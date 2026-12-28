// The one building block everything is drawn from, and what a model is.
import { mat, THREE } from './engine';
import type { Entity, Events } from './sim/parts';
import type { World } from './sim/world';

export const INK = '#22252c';
export const WATER = '#5fa9d8';
export const cube = new THREE.BoxGeometry();

type V3 = [number, number, number];
export function part(parent: THREE.Object3D, color: string, p: V3, s: V3) {
  const m = new THREE.Mesh(cube, mat(color));
  m.position.set(...p);
  m.scale.set(...s);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export interface Model {
  root: THREE.Group;
  kick?(what: keyof Events, hard: number): void;
  tick?(e: Entity, dt: number, w: World): void;
}
