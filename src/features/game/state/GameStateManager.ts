import type { BBoxProperty } from '../boundingBoxes/GameBoundingBoxTypes';
import type { GameCheckpoint } from '../chapter/GameChapterTypes';
import type { ItemId } from '../commons/CommonTypes';
import { GamePosition } from '../commons/CommonTypes';
import GameMap from '../location/GameMap';
import type { LocationId } from '../location/GameMapTypes';
import { GameItemType } from '../location/GameMapTypes';
import type { GameMode } from '../mode/GameModeTypes';
import GameObjective from '../objective/GameObjective';
import type { ObjectProperty } from '../objects/GameObjectTypes';
import { convertMapToArray } from '../save/GameSaveHelper';
import GameGlobalAPI from '../scenes/gameManager/GameGlobalAPI';
import SourceAcademyGame from '../SourceAcademyGame';
import GameTask from '../task/GameTask';
import type { TaskDetail } from '../task/GameTaskTypes';
import { mandatory } from '../utils/GameUtils';
import type { StateObserver } from './GameStateTypes';

/**
 * Manages all states related to story, chapter, or checkpoint;
 * e.g. checkpoint objectives, objects' property, bboxes' property.
 *
 * Other than this manager, all other manager should not need to
 * manage their own state.
 *
 * Employs observer pattern, and notifies its subjects on state update.
 */

class GameStateManager {
  private subscribers: Map<GameItemType, StateObserver>;

  private gameMap: GameMap;
  private checkpointObjective: GameObjective;
  private checkpointTask: GameTask;
  private chapterNewlyCompleted: boolean;
  private quizScores: Map<ItemId, number>;

  private updatedLocations: Set<LocationId>;
  private triggeredInteractions: Map<ItemId, boolean>;
  private triggeredStateChangeActions: ItemId[];

  constructor(gameCheckpoint: GameCheckpoint) {
    this.subscribers = new Map<GameItemType, StateObserver>();

    this.gameMap = gameCheckpoint.map;
    this.checkpointObjective = gameCheckpoint.objectives;
    this.checkpointTask = gameCheckpoint.tasks;
    this.chapterNewlyCompleted = false;
    this.quizScores = new Map<ItemId, number>();

    this.updatedLocations = new Set(this.gameMap.getLocationIds());
    this.triggeredInteractions = new Map<ItemId, boolean>();
    this.triggeredStateChangeActions = [];

    this.loadStatesFromSaveManager();
  }

  private loadStatesFromSaveManager() {
    this.triggeredStateChangeActions = this.getSaveManager().getTriggeredStateChangeActions();

    this.getSaveManager()
      .getTriggeredInteractions()
      .forEach(interactionId => this.triggerInteraction(interactionId));

    this.getSaveManager()
      .getCompletedObjectives()
      .forEach(objective => this.checkpointObjective.setObjective(objective, true));

    this.getSaveManager()
      .getCompletedTasks()
      .forEach(task => {
        this.checkpointTask.setTask(task, true);
        this.checkpointTask.showTask(task);
      });

    this.getSaveManager()
      .getIncompleteTasks()
      .forEach(task => {
        this.checkpointTask.setTask(task, false);
        this.checkpointTask.showTask(task);
      });

    this.quizScores = new Map(this.getSaveManager().getQuizScores());

    this.chapterNewlyCompleted = this.getSaveManager().getChapterNewlyCompleted();
  }

  ///////////////////////////////
  //        Subscribers        //
  ///////////////////////////////

  public watchGameItemType(gameItemType: GameItemType, stateObserver: StateObserver) {
    this.subscribers.set(gameItemType, stateObserver);
  }

  private getSubscriberForItemType(gameItemType: GameItemType) {
    return this.subscribers.get(gameItemType);
  }

  ///////////////////////////////
  //        Interaction        //
  ///////////////////////////////

  public triggerInteraction(id: string): void {
    this.triggeredInteractions.set(id, true);
  }

  /**
   * Record a state-change action that has been triggered.
   * State-change actions refer to actions that modify the map's
   * original state
   */
  public triggerStateChangeAction(actionId: ItemId): void {
    this.triggeredStateChangeActions.push(actionId);
  }

  public hasTriggeredInteraction(id: string): boolean | undefined {
    return this.triggeredInteractions.get(id);
  }

  ///////////////////////////////
  //          Notifs          //
  ///////////////////////////////

  public addLocationNotif(locationId: LocationId) {
    this.updatedLocations.add(locationId);
  }

  public removeLocationNotif(locationId: LocationId) {
    this.updatedLocations.delete(locationId);
  }

  public hasLocationNotif(locationId: LocationId) {
    return this.updatedLocations.has(locationId);
  }

  public isCurrentLocation(locationId: LocationId) {
    return locationId === GameGlobalAPI.getInstance().getCurrLocId();
  }

  ///////////////////////////////
  //       Location Mode       //
  ///////////////////////////////

  public getLocationModes(locationId: LocationId): GameMode[] {
    return Array.from(this.gameMap.getLocationAtId(locationId).modes) || [];
  }

  /**
   * Add a mode to a location. If this is not the current location,
   * then add a notification.
   */
  public addLocationMode(locationId: LocationId, mode: GameMode) {
    this.gameMap.getLocationAtId(locationId).modes.add(mode);
    if (!this.isCurrentLocation(locationId)) {
      this.addLocationNotif(locationId);
    }
  }

  /**
   * Remove a mode from a location. If this is not the current location,
   * then add a notification.
   */
  public removeLocationMode(locationId: LocationId, mode: GameMode) {
    this.gameMap.getLocationAtId(locationId).modes.delete(mode);
    if (!this.isCurrentLocation(locationId)) {
      this.addLocationNotif(locationId);
    }
  }

  ///////////////////////////////
  //        State Check        //
  ///////////////////////////////

  public getGameItemsInLocation(gameItemType: GameItemType, locationId: LocationId): ItemId[] {
    const location = this.gameMap.getLocationAtId(locationId);
    const items = location[gameItemType as keyof typeof location];
    // Non-strict equality check to match both null and undefined
    return items == undefined ? [] : Array.from(items);
  }

  /**
   * Add an item ID of a game item type in gamemap's location.
   * Either render the change instantly, or place a notification inside another location
   */
  public addItem(gameItemType: GameItemType, locationId: LocationId, itemId: ItemId) {
    const location = this.gameMap.getLocationAtId(locationId);
    const items = location[gameItemType as keyof typeof location];
    (items as Set<any> | undefined)?.add(itemId);

    if (this.isCurrentLocation(locationId)) {
      this.getSubscriberForItemType(gameItemType)?.handleAdd(itemId);
    } else {
      this.addLocationNotif(locationId);
    }
  }

  /**
   * Remove an item ID from game items in gamemap's location.
   * If ID is not found within the game item list, nothing will be executed.
   * Either render the change instantly, or place a notification inside another location
   */
  public removeItem(gameItemType: GameItemType, locationId: LocationId, itemId: string) {
    const location = this.gameMap.getLocationAtId(locationId);
    const items = location[gameItemType as keyof typeof location];
    (items as Set<any> | undefined)?.delete(itemId);

    if (this.isCurrentLocation(locationId)) {
      this.getSubscriberForItemType(gameItemType)?.handleDelete(itemId);
    } else {
      this.addLocationNotif(locationId);
    }
  }

  public setObjProperty(id: ItemId, newObjProp: ObjectProperty) {
    this.gameMap.setItemInMap(GameItemType.objects, id, newObjProp);

    this.gameMap.getLocations().forEach((location, locId) => {
      if (!location.objects.has(id)) {
        return;
      }

      if (this.isCurrentLocation(locId)) {
        this.getSubscriberForItemType(GameItemType.objects)?.handleMutate(id);
      } else {
        this.addLocationNotif(locId);
      }
    });
  }

  public setBBoxProperty(id: ItemId, newBBoxProp: BBoxProperty) {
    this.gameMap.setItemInMap(GameItemType.boundingBoxes, id, newBBoxProp);

    this.gameMap.getLocations().forEach((location, locId) => {
      if (!location.boundingBoxes.has(id)) {
        return;
      }

      if (this.isCurrentLocation(locId)) {
        this.getSubscriberForItemType(GameItemType.boundingBoxes)?.handleMutate(id);
      } else {
        this.addLocationNotif(locId);
      }
    });
  }

  public moveCharacter(id: ItemId, newLocation: LocationId, newPosition: GamePosition) {
    this.getCharacterAtId(id).defaultPosition = newPosition;

    this.gameMap.getLocations().forEach((location, locId) => {
      if (!location.characters.has(id)) {
        return;
      }
      this.removeItem(GameItemType.characters, locId, id);
    });

    this.addItem(GameItemType.characters, newLocation, id);
  }

  public updateCharacter(id: ItemId, newExpression: string) {
    this.getCharacterAtId(id).defaultExpression = newExpression;

    this.gameMap.getLocations().forEach((location, locId) => {
      if (!location.characters.has(id)) {
        return;
      }

      if (this.isCurrentLocation(locId)) {
        this.getSubscriberForItemType(GameItemType.characters)?.handleMutate(id);
      } else {
        this.addLocationNotif(locId);
      }
    });
  }

  ///////////////////////////////
  //    Chapter Objectives     //
  ///////////////////////////////

  public areAllObjectivesComplete(): boolean {
    return this.checkpointObjective.isAllComplete();
  }

  /**
   * Checks whether a specific objective has been completed.
   * If the objective does not exist, this method still returns true.
   */
  public isObjectiveComplete(key: string): boolean {
    return this.checkpointObjective.getObjectiveState(key);
  }

  /**
   * Check whether the objectives are complete or not.
   * All specified objectives must be complete for this method
   * to return true.
   */
  public areObjectivesComplete(keys: string[]): boolean {
    let result = true;
    keys.forEach(key => (result = result && this.isObjectiveComplete(key)));
    return result;
  }

  public completeObjective(key: string): void {
    this.checkpointObjective.setObjective(key, true);
  }

  ///////////////////////////////
  //    Chapter Tasks          //
  ///////////////////////////////

  /**
   * Checks whether a specific task has been completed.
   * If the task does not exist, this method still returns true.
   */
  public isTaskComplete(key: string): boolean {
    return this.checkpointTask.getTaskState(key);
  }

  /**
   * Check whether the tasks are complete or not.
   * All specified tasks must be complete for this method
   * to return true.
   */
  public areTasksComplete(keys: string[]): boolean {
    let result = true;
    keys.forEach(key => (result = result && this.isTaskComplete(key)));
    return result;
  }

  public completeTask(key: string): void {
    this.checkpointTask.setTask(key, true);
  }

  public showTask(key: string): void {
    this.checkpointTask.showTask(key);
  }

  public getAllVisibleTaskData(): Array<[TaskDetail, boolean]> {
    return this.checkpointTask.getAllVisibleTaskData();
  }

  ///////////////////////////////
  //          Quiz             //
  ///////////////////////////////

  /** Checks whether a quiz has been obtained full marks. */
  public isQuizComplete(quizId: string): boolean {
    return this.quizScores.get(quizId) === GameGlobalAPI.getInstance().getQuizLength(quizId);
  }

  public isQuizAttempted(quizId: string): boolean {
    return this.quizScores.has(quizId);
  }

  /**
   * Get the score of a quiz.
   * Return 0 if the quiz has not been played.
   */
  public getQuizScore(quizId: ItemId): number {
    const score = this.quizScores.get(quizId);
    return score ?? 0;
  }

  public setQuizScore(quizId: string, newScore: number) {
    this.quizScores.set(quizId, newScore);
  }

  ///////////////////////////////
  //          Saving           //
  ///////////////////////////////

  public getCompletedObjectives(): ItemId[] {
    return convertMapToArray(this.checkpointObjective.getObjectives());
  }

  public getCompletedTasks(): ItemId[] {
    return convertMapToArray(this.checkpointTask.getAllTasks());
  }

  /** Gets array of all tasks that have been displayed but yet to be completed. */
  public getIncompleteTasks(): ItemId[] {
    return this.checkpointTask.getAllIncompleteTasks();
  }

  public getTriggeredInteractions(): string[] {
    return convertMapToArray(this.triggeredInteractions);
  }

  /**
   * Return an array interactions of state-change actions that have been triggered
   * State-change actions refer to actions that modify the game map's original state
   */
  public getTriggeredStateChangeActions(): string[] {
    return this.triggeredStateChangeActions;
  }

  /**
   * Return an array containing [string, number] pairs
   * representing quizzes and the corresponding scores.
   */
  public getQuizScores(): [string, number][] {
    return [...this.quizScores];
  }

  public getGameMap = () => this.gameMap;
  public getCharacterAtId = (id: ItemId) => mandatory(this.gameMap.getCharacterMap().get(id));

  private getSaveManager = () => SourceAcademyGame.getInstance().getSaveManager();
  public getChapterNewlyCompleted = () => this.chapterNewlyCompleted;
}

export default GameStateManager;
