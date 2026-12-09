"use strict"
//
//  Created by Zedwick, 2026
//  Copyright 2026 Overte e.V.
//

const Logger = require("../Logger.js");
const TactileElements = require("../element/index.js");
const Pointer = require("../element/data/Pointer.js");
const BaseRenderer = require("./BaseRenderer.js");
const documentManager = require("../TactileStore.js").documentManager;
const RenderTask = require("./RenderTask.js");

/**
 * @typedef {Object} DocumentElementIds
 * @property {number} documentId
 * @property {number} elementId
 */

/**
 * Render TactileElements to an Overte world
 * @property {string} renderContext
 * @property {string} rootEntityId
 * @property {Array<string>} entities
 * @property {number} scale - The scale at which to render elements
 * @property {Vec3} originOffset
 * @property {Map} entityMap - entityId, elementId
 * @property {Map} elementMap
 * @property {Map} clickableElementMap
 * @property {Map<string,DocumentElementIds>} entityToDocumentAndElementIds
 * @property {Vec3} position - The position in the world
 * @property {Quat} orientation - The orientation in the world
 * @property {Vec3} dimensions
 * @property {number} rootWidth
 * @property {number} rootHeight
 * @property {number} rendererCount - The number of times this renderer has rendered
 * @property {Vec3} rootPosition - The location in the world where the root element is rendered
 * @property {Vec3} rootEntityPosition - The root entity's position in the world
 * @property {Vec3} rootEntityRotation - The root entity's world rotation
 */
class TactileRenderer extends BaseRenderer {
    #rootEntityId

    constructor(options = {}) {
        super(options);
        //this.element = options.element ?? null;
        this.renderContext = options.renderContext ?? "local";
        this.#rootEntityId = options.rootEntityId ?? null;
        this.entities = options.entities ?? [];
        this.scale = options.scale ?? 1;
        this.originOffset = options.originOffset ?? { x: 0, y: 0, z: 0 };
        this.entityMap = new Map();
        this.elementMap = new Map();

        this.clickableElementMap = new Map();

        this.entityToDocumentAndElementIds = new Map() // entityId: { documentId, elementId }

        this.position = options.position ?? { x: 0, y: 0, z: 0 };
        this.orientation = options.orientation ?? { x: 0, y: 0, z: 0, w: 1 };
        this.dimensions = {x: 0, y: 0, z: 0}
        this.rootWidth = 0;
        this.rootHeight = 0;

        this.subscribe();

        Script.scriptEnding.connect(() => {
            this.cleanup();
            Logger.debug("TactileRenderer ended.");
        });

        this.rendererCount = 0;
    }

    subscribe() {
        Entities.mousePressOnEntity.connect(this.onMousePressOnEntity.bind(this));
        Entities.hoverEnterEntity.connect(this.onHoverEnterEntity.bind(this));
        Entities.hoverLeaveEntity.connect(this.onHoverLeaveEntity.bind(this));
        Entities.mouseReleaseOnEntity.connect(this.onMouseReleaseOnEntity.bind(this));
        Entities.scrollOnEntity.connect(this.onScrollOnEntity.bind(this));
        Entities.mouseMoveOnEntity.connect(this.onMouseMoveOnEntity.bind(this));
        Entities.hoverOverEntity.connect(this.onHoverOverEntity.bind(this));
    }

    getElementFromEntityId(entityId) {
        const documentElementIds = this.entityToDocumentAndElementIds.get(entityId);
        if (!documentElementIds) return;
        const documentId = documentElementIds.documentId;
        const elementId = documentElementIds.elementId;
        if (typeof documentId == 'undefined' || typeof elementId == 'undefined') {
            Logger.warn("Received a DocumentElementId from TactileRenderer, but the data was incomplete.", documentId, elementId);
            return;
        }
        const document = documentManager.getDocument(documentId);
        return document.getElement(elementId);
    }
    
    pointerEventToPointer(pointerEvent) {
        const POINTER_TYPES = ["mouse", "leftHandController", "rightHandController"];
        
        const localPointerPos = this.translateWorldCoordToDocumentCoord(pointerEvent.pos3D);
        
        Logger.debug(`pos3D: ${JSON.stringify(pointerEvent.pos3D)}, pointerPos: ${JSON.stringify(localPointerPos)}`);
        
        return {
            type: POINTER_TYPES[pointerEvent.id],
            pointerId: pointerEvent.id,
            pos2D: localPointerPos,
            pos3D: undefined, // TODO: Should be localPointerPos w/ depth
            buttons: (pointerEvent.isPrimaryHeld ? 0b001 : 0) &
                     (pointerEvent.isSecondaryHeld ? 0b010 : 0) &
                     (pointerEvent.isTertiaryHeld ? 0b100 : 0),
            modifierKeys: pointerEvent.keyboardModifiers,
        }
    }

    onMousePressOnEntity(entityId, pointerEvent) {
        if (!pointerEvent.isPrimaryButton) return;
        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        element.elementPressed.emit(element.documentId, element.id, this.pointerEventToPointer(pointerEvent));
    }

    onHoverEnterEntity(entityId, pointerEvent) {
        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        element.elementHoverStarted.emit(element.documentId, element.id, this.pointerEventToPointer(pointerEvent));
    }

    onHoverLeaveEntity(entityId, pointerEvent) {
        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        element.elementHoverStopped.emit(element.documentId, element.id, this.pointerEventToPointer(pointerEvent));
    }

    onMouseReleaseOnEntity(entityId, pointerEvent) {
        if (!pointerEvent.isPrimaryButton) return;

        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        element.elementReleased.emit(element.documentId, element.id, this.pointerEventToPointer(pointerEvent));
    }

    onScrollOnEntity(entityId, pointerEvent) {
        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        element.elementScroll.emit(element.documentId, element.id, this.pointerEventToPointer(pointerEvent));
    }
    
    onMouseMoveOnEntity(entityId, pointerEvent) {
        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        const pointer = this.pointerEventToPointer(pointerEvent);
        element.elementMouseMove.emit(element.documentId, element.id, pointer);
        element.document.documentMouseMove.emit(element.documentId, pointer);
    }
    
    onHoverOverEntity(entityId, pointerEvent) {
        const element = this.getElementFromEntityId(entityId);
        if (!(element instanceof TactileElements.TactileElement)) return;
        const pointer = this.pointerEventToPointer(pointerEvent);
        element.elementHoverOver.emit(element.documentId, element.id, this.pointerEventToPointer(pointerEvent));
        element.document.documentHoverOver.emit(element.documentId, pointer);
    }

    get rootEntityId() {
        return this.#rootEntityId;
    }

    set rootEntityId(entityId) {
        this.#rootEntityId = entityId;
        return this;
    }

    get rootEntityPosition() {
        return this.position; // TODO: Get updated entity position
    }

    get rootEntityRotation() {
        return this.orientation; // TODO: Get updated entity orientation
    }

    get rootPosition() {
        return this.rootEntityId == undefined ? this.position : this.rootEntityPosition; // TODO: What if the root element somehow has a non-origin x/y?
    }

    addElement(layoutElement, entityId) {
        this.entities.push(entityId);
        this.entityMap.set(layoutElement.id, entityId);
        this.elementMap.set(entityId, layoutElement.id);
        return this;
    }

    removeElement(layoutElementOrId) {
        const id = layoutElementOrId instanceof LayoutElement.id ?? layoutElementOrId; // TODO What??
        const entityId = this.entityMap.get(id);
        Entities.deleteEntity(entityId);
        this.entities.delete(id);
        this.entityMap.delete(id);
        this.elementMap.delete(entityId);
        return this;
    }

    /**
     * Final cleanup tasks before this renderer ceases activities
     */
    cleanup() {
        for (const entityId of this.entities) {
            Entities.deleteEntity(entityId);
        }
    }

    /**
     * Creates an entity to represent the given element
     * @param {TactileElement} element
     * @param {boolean} isRoot - Is this entity the root entity all other entities will be parented to?
     */
    createEntity(element, isRoot, renderType = "local") {
        Logger.debug(`createEntity ... element.id=${element.id}, element.documentId=${element.documentId}, offsetZ=${element.offsetZ}, depth=${element.depth}`);

        Logger.debug(`render element ${this.rendererCount} has a depth of ${element.depth} with offset of ${element.offsetZ} and parent depth of ${element.parent?.depth}`);
        if (isRoot) {
            // this is the root element, save its entityId seperately.
            Logger.debug("Before I create root entity; saving some details...");
            this.dimensions = {x: element.cache.width, y: element.cache.height, z: 0.2};
            Logger.debug(` ... dimensions: ${JSON.stringify(this.dimensions)}`);
            //this.entityOrigin = {x: entityProperties.position.x - (element.cache.width/2), y: entityProperties.position.y - (element.cache.height/2), z: entityProperties.position.z - 0.1}
            Logger.debug(` ... entityOrigin: ${JSON.stringify(this.entityOrigin)}`);
            Logger.debug("...done!");
        }
        const entityProperties = this.entityProperties(element);
        Logger.debug(`Placing entity ${element.id} (${this.rendererCount}) @ ${JSON.stringify(entityProperties.position)}`);
        const entityId = Entities.addEntity(entityProperties, renderType);

        Logger.debug(`Element ${element.id} entity created with id ${entityId}`);

        // Store entities for later
        this.entities.push(entityId);
        this.entityMap.set(element.id, entityId);
        this.elementMap.set(entityId, element.id);
        this.entityToDocumentAndElementIds.set(entityId, {
            documentId: element.documentId,
            elementId: element.id,
        })

        if (isRoot) {
            // this is the root element, save its entityId seperately.
            Logger.debug("Created root entity; saving some details...");
            this.rootEntityId = entityId;
            Logger.debug(` ... rootEntityId: ${this.rootEntityId}`);
            Logger.debug("...done!");
        }
        this.rendererCount += 1;
        return entityId;
    }

    /**
     * Creates entityProperties for rendering the given element
     * @param {Object} element
     */
    entityProperties(element) {
        Logger.debug(element.id, "entityProperties - start");
        const DEFAULT_ENTITY_PROPERTIES = {
            All: {
                description: "",
                rotation: { x: 0, y: 0, z: 0, w: 1 },
                collidesWith: "static,dynamic,kinematic,otherAvatar,myAvatar",
                collisionSoundURL: "",
                cloneable: false,
                ignoreIK: true,
                canCastShadow: true,
                href: "",
                script: "",
                serverScripts: "",
                velocity: {
                    x: 0,
                    y: 0,
                    z: 0
                },
                angularVelocity: {
                    x: 0,
                    y: 0,
                    z: 0
                },
                restitution: 0.5,
                friction: 0.5,
                density: 1000,
                dynamic: false,
                grab: {
                    grabbable: false,
                    equipable: false,
                }
            },
            Grid: {
                type: "Grid",
                followCamera: false,
                majorGridEvery: 1,
                minorGridEvery: 0.2,
            },
            Model: {
                type: "Model",
                collisionShape: "none",
                compoundShapeURL: "",
                animation: {
                    url: "",
                    running: false,
                    allowTranslation: false,
                    loop: true,
                    hold: false,
                    currentFrame: 0,
                    firstFrame: 0,
                    lastFrame: 100000,
                    fps: 30.0,
                }
            },
            PolyLine: {
                type: "PolyLine",
            },
            Text: {
                type: "Text",
                text: "Text",
                textColor: { red: 255, green: 255, blue: 255 },
                backgroundColor: { red: 0, green: 0, blue: 0 },
                lineHeight: 0.06,
                faceCamera: false,
            }
        }

        const position = this.TwoToThreeD(element.cache.absoluteX,
                                          element.cache.absoluteY,
                                          element.cache.width,
                                          element.cache.height,
                                          element.absoluteZ,
                                          element.id == 0);

        Logger.debug(`zDepth debug - zdepth: ${element.zDepth}, offsetZ: ${element.offsetZ}, absoluteZ: ${element.absoluteZ}`);

        // set default properties
        let properties = { ... DEFAULT_ENTITY_PROPERTIES.All,
                            name: `Tactile Element ${element.id} (${this.rendererCount})`,
                            position: position,
                            rotation: this.rootEntityRotation,
                            parentID: element.id == 0 ? "{00000000-0000-0000-0000-000000000000}" : this.rootEntityId,
                            dimensions: [element.cache.width, element.cache.height, element.zDepth],
                            unlit: element.unlit,
        }

        Logger.debug(element.id, "entityProperties - switch time!");

        Logger.debug(element.id, "element.type is", element.type);

        function giveFeedbackModelNotSupported() {
            console.warn(`Model data provided but is not supported when rendering ${element.type}.`)
        }

        // Add variant-specific properties
        switch(element.type) {
            case 'TextElement':
                Logger.debug(element.id, "entityProperties - TextElement!");
                if (element.model) giveFeedbackModelNotSupported();
                properties = { ... properties, ... DEFAULT_ENTITY_PROPERTIES.Text }
                properties.text = element.text;
                properties.backgroundColor = element.color;
                properties.backgroundAlpha = element.alpha;
                properties.textColor = element.textColor;
                properties.textAlpha = element.textAlpha;
                properties.lineHeight = element.lineHeight;
                break;
            case 'GridElement':
                Logger.debug(element.id, "entityProperties - GridElement!");
                if (element.model) giveFeedbackModelNotSupported();
                properties = { ... properties, ... DEFAULT_ENTITY_PROPERTIES.Grid }

                break;
            case 'LineElement':
                Logger.debug(element.id, "entityProperties - LineElement!");
                if (element.model) giveFeedbackModelNotSupported();
                properties = { ... properties, ... DEFAULT_ENTITY_PROPERTIES.PolyLine };
                properties.linePoints = element.linePoints.map(point => {
                    return {
                        x: point.x - element.parent.cache.width/2,
                        y: element.parent.cache.height/2 - point.y,
                        z: point.z
                    }
                });
                properties.normals = element.normals;
                properties.strokeWidths = element.strokeWidths;
                properties.textures = element.textures;
                properties.isUVModeStretch = element.isUVModeStretch;
                properties.glow = element.glow;
                properties.faceCamera = element.faceCamera;
                break;
            default:
                Logger.debug(element.id, "entityProperties - default!")
                if (element.model && element.model.modelUrl != "") {
                    properties = { ... properties, ... DEFAULT_ENTITY_PROPERTIES.Model };
                    const model = element.model;
                    properties.modelURL = model.modelUrl;
                    properties.modelScale = model.modelScale;
                    properties.useOriginalPivot = model.useOriginalPivot;
                    properties.shapeType = model.shapeType;
                    properties.compoundShapeURL = model.compoundShapeUrl;
                    properties.animation = model.animation;
                    properties.groupCulled = model.groupCulled;

                    const currentAnimation = element.currentAnimation;
                    // Animation "none" is reserved for *no animation*
                    // NOTE: This currently does not work as it is not possible to remove animations from a Model entity, only replace the current animation with a valid new animation file. See https://github.com/overte-org/overte/issues/2418
                    const animation = model.animations && element.currentAnimation != "none"
                            ? model.animations[currentAnimation]
                            : undefined;
                    properties.animation = animation
                                           ? animation.toAnimationProperties()
                                           : {};

                } else {
                    properties.type = "Box";
                    properties.color = element.color;
                    properties.alpha = element.alpha;
                }
                break;
        }

        Logger.debug("entityProperties - I switched.");

        return properties;
    }

    /**
     * Updates the entity which the given element is rendered to
     */
    updateEntity(element, isRoot) {
        const entityProperties = this.entityProperties(element);
        const entityId = this.entityMap.get(element.id);

        Entities.editEntity(entityId, entityProperties);

        // Set up second pass refinement render tasks
        this.refineElement(element);
    }

    refineModel(element, entityId) {
        if (!(element.model && element.model.modelUrl && element.model.maintainNaturalProportions)) return true;
        // Check if model has finished loading, else reschedule refine task.
        if (!Entities.isLoaded(entityId)) {
            Logger.debug(`Element ${element.id}'s entity ${entityId} is not yet ready, so cannot read model data. Will try again next render pass.`);
            return false;
        }

        Logger.debug("Refining model element...")

        // Get the model's naturalDimensions
        // NOTE: This currently retrieves all entityProperties,
        // as naturalDimensions cannot be asked for specifically;
        // see [Issue #2415](https://github.com/overte-org/overte/issues/2415).
        const entityProperties = Entities.getEntityProperties(entityId);
        const naturalDimensions = entityProperties.naturalDimensions;

        const dimensions = entityProperties.dimensions;

        // Resize the entity to match the model's ratios,
        // restricted to within the element's size.
        const scaleLimits = {
            x: dimensions.x / naturalDimensions.x,
            y: dimensions.y / naturalDimensions.y,
            z: dimensions.z / naturalDimensions.z
        }

        const scale = Math.min(scaleLimits.x,
                               scaleLimits.y,
                               scaleLimits.z);

        const scaledDimensions = Vec3.multiply(entityProperties.naturalDimensions,
                                               scale);

        Entities.editEntity(entityId, {
            dimensions: scaledDimensions,
        });

        Logger.debug("... done!");

        return true;
    }

    /**
     * Run a second-pass to refine the render of an element.
     *
     * This is used when an element's render depends on details only known once the entity has finished loading.
     *
     * @param {TactileElement}
     */
    refineElement(element) {
        const entityId = this.entityMap.get(element.id);
        if (!entityId) return;
        let retry;

        if (!this.refineModel(element, entityId) && !retry) retry = true;

        if (retry) {
            // queue another refine render task for this element
            // as one of the refine methods was not ready to complete.

            this.addRenderTask(new RenderTask(element,
                                                element.document,
                                                RenderTask.REFINE));
        }

        // TODO: Refine TextElement
        // if (element instanceof TextElement) {
        //     this.addRenderTask(new RenderTask(element,
        //                                       document,
        //                                       RenderTask.REFINE));
        // }
    }

    /**
     * Renders the given element's current state into the world
     */
    renderElement(element) {
        const entityId = this.entityMap.get(element.id);
        const isRoot = element.id == 0;
        if (entityId) {
            this.updateEntity(element, isRoot);
        } else {
            const entityID = this.createEntity(element, isRoot, this.renderContext); // TODO: IsRoot? need to check if it's a TactileDocument

            // Setup interactive callbacks

            // ButtonElement
            // TODO: Disconnect when element is no longer being rendered
            if (element instanceof TactileElements.ButtonElement) {
                element.elementPressed.connect((documentId, elementId) => {
                    Logger.debug("renderElement button elementPressed");
                    const document = documentManager.getDocument(documentId);
                    const buttonElement = document.getElement(elementId);
                    buttonElement.color = buttonElement.buttonColorPressed;
                    buttonElement.zDepth = buttonElement.buttonPressDepth;
                });
                element.elementReleased.connect((documentId, elementId) => {
                    Logger.debug("renderElement button elementReleased");
                    const document = documentManager.getDocument(documentId);
                    const buttonElement = document.getElement(elementId);
                    buttonElement.color = buttonElement.buttonColorHover;
                    buttonElement.zDepth = 0.02; // TODO: This should not be hardcoded
                });
                element.elementHoverStarted.connect((documentId, elementId) => {
                    Logger.debug("renderElement button elementHoverStarted");
                    const document = documentManager.getDocument(documentId);
                    const buttonElement = document.getElement(elementId);
                    buttonElement.color = buttonElement.buttonColorHover;
                });
                element.elementHoverStopped.connect((documentId, elementId) => {
                    Logger.debug("renderElement button elementHoverStopped");
                    const document = documentManager.getDocument(documentId);
                    const buttonElement = document.getElement(elementId);
                    buttonElement.color = buttonElement.buttonColorReleased;
                });
            }


            // Set up second pass refinement render tasks
            this.refineElement(element);
        }
    }

    /**
     * Renders the absence of the given element into the world
     */
    destroyElement(element) {
        // First destroy its children
        for (const childElement of element.elements) {
            this.destroyElement(childElement);
        }
        Logger.debug("Destroying element", element.id);
        const entityId = this.entityMap.get(element.id);
        if (entityId) {
            Entities.deleteEntity(entityId);

            const index = this.entities.indexOf(entityId);
            this.entities.splice(index, 1);
            this.entityMap.delete(element.id);
            this.elementMap.delete(entityId);
            this.entityToDocumentAndElementIds.delete(entityId);
        } else {
            Logger.warn("Asked to destroy element entity, but element has not been rendered; no such entity known to exist.", element.id, this.entityMap.get(element.id));
        }
    }
    
    // Helpers

    /**
     * Convert 2D coordinates to 3D coordinates for rendering to world
     */
    TwoToThreeD(x,
                y,
                width = 0,
                height = 0,
                offsetZ = 0,
                isRoot = false) {
        // Adjusted origin
        // 2D elements are positioned by their top left corner, whilst 3D entities are positioned by their center;
        //
        const origin = Vec3.sum(this.rootPosition, {
            x: -(this.dimensions.x/2),
            y: (this.dimensions.y/2),
            z: 0
        });

        const offsetFromOrigin = Vec3.multiplyQbyV(this.orientation, {
            x: (x) * this.scale + (width/2),
            y: (-y) * this.scale - (height/2),
            z: offsetZ,
        });

        Logger.debug(`TwoToThreeD .. x=${x}, y=${y}, offsetZ=${offsetZ}, width=${width}, height=${height}, isRoot=${isRoot}, origin={x:${origin.x},y:${origin.y},z:${origin.z}}, offsetFromOrigin={x:${offsetFromOrigin.x},y:${offsetFromOrigin.y},z:${offsetFromOrigin.z}}`);

        return Vec3.sum(origin, offsetFromOrigin);
    }
    
    /**
     * Converts 3D world coordinates into 2D plane coordinates
     * 
     * @param {Vec3} worldCoord - The 3D world coordinates of a point across the surface of the entity
     */
    translateWorldCoordToDocumentCoord(worldCoord) {
        const entityProperties = Entities.getEntityProperties(this.rootEntityId, ["position", "dimensions", "rotation"])
        const position = entityProperties.position;
        const dimensions = entityProperties.dimensions;
        const rotation = entityProperties.rotation;
        
        let localPoint = Vec3.subtract(worldCoord, position);

        const inverseRotation = { x: -rotation.x, y: -rotation.y, z: -rotation.z, w: rotation.w }

        const localPosition = Vec3.multiplyQbyV(inverseRotation, localPoint);

        const localX = localPosition.x + dimensions.x/2;
        const localY = -localPosition.y + dimensions.y/2;

        return { x: localX, y: localY };
    }
}

module.exports = TactileRenderer;
