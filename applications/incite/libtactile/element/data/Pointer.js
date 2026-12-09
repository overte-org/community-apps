//
//  Created by Zedwick, 2026
//  Copyright 2026 Overte e.V.
//
"use strict"

/**
 * Pointer data
 */
class Pointer {
    #type;
    #pos2D;
    #pos3D;
    #buttons;
    #modifierKeys;
    
    constructor(data = {}) {
        this.#type = data.type; // Overte: pointerEvent.id, web PointerEvent: pointerType
        this.#pointerId = data.pointerId;
        this.#pos2D = data.pos2D; // Overte: pointerEvent.pos2D
        this.#pos3D = data.pos3D; // Overte: pointerEvent.pos3D
        this.#buttons = data.buttons;
        this.#modifierKeys = data.modifierKeys;
        
    }
    
    /**
     * The type of this pointer; mouse, hand controller, etc.
     * 
     * @default "none"
     * @type {string}
     */
    get type() { // TODO make this a strictly defined enum or whatever
        return this.#type;
    }
    
    set type(string) {
        this.#type = string;
    }
    
    /**
     * The ID of this pointer
     * 
     * @type {number}
     */
    get pointerId() {
        return this.#pointerId;
    }
    
    set pointerId(number) {
        this.#pointerId = number;
    }
    
    /**
     * The 2D position of the pointer across the surface of the document
     * 
     * @default { x: 0, y: 0 }
     * @type {Vec2}
     */
    get pos2D() {
        return this.#pos2D;
    }
    
    set pos2D(vec2) {
        this.#pos2D = vec2;
    }
    
    /**
     * The 3D position of the pointer in relation to the document's position in 3D space. This relative position depends on the implementation; for Overte this is relative to the center of document, which is its position in the world.
     * 
     * @default { x: 0, y: 0, z: 0 }
     * @type {Vec3}
     */
    get pos3D() {
        return this.#pos3D;
    }
    
    set pos3D(vec3) {
        this.#pos3D = vec3;
    }
    
    /**
     * The button bitmask for buttons currently pressed.
     * 1: primary
     * 2: secondary
     * 3: tertiary
     * 
     * @default 0
     * @type {number}
     */
    get buttons() {
        return this.#buttons;
    }
    
    set buttons(number) {
        this.#buttons = number;
    }
    
    /**
     * Modifier keys currently held
     * 
     * @default 0
     * @type {number}
     */
    get modifierKeys() {
        return this.#modifierKeys;
    }
    
    set modifierKeys(number) {
        this.#modifierKeys = number;
    }
    
    /**
     * Checks if the primary button is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isPrimaryButton() {
        return (this.buttons & 1) !== 0;
    }
    
    /**
     * Checks if the secondary button is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isSecondaryButton() {
        return (this.buttons & 2) !== 0;
    }
    
    /**
     * Checks if the tertiary button is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isTertiaryButton() {
        return (this.buttons & 4) !== 0;
    }
    
    /**
     * Checks if a shift key is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isShift() {
        return (this.modifierKeys & 0x02000000) !== 0;
    }
    
    /**
     * Checks if a control key is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isControl() {
        return (this.modifierKeys & 0x04000000) !== 0;
    }
    
    /**
     * Checks if an alt key is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isAlt() {
        return (this.modifierKeys & 0x08000000) != 0;
    }
    
    /**
     * Checks if a meta key is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isMeta() {
        return (this.modifierKeys & 0x10000000) !== 0;
    }
    
    /**
     * Checks if a numpad key is currently held down
     * 
     * @default false
     * @type {boolean}
     */
    isKeypad() {
        return (this.modifierKeys & 0x20000000) !== 0;
    }
    
    /**
     * Checks if an AltGr or Mode_switch key is pressed; X11 only.
     * 
     * @default false
     * @type {boolean}
     */
    isGroup() {
        return (this.modifierKeys & 0x40000000) !== 0;
    }
    
        
    
    
}
