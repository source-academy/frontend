import { cloneDeep, uniq } from 'lodash-es';
import { v4 } from 'uuid';

import {
  type AchievementGoal,
  type AchievementItem,
  AchievementStatus,
  defaultGoalProgress,
  type GoalDefinition,
  type GoalProgress,
  GoalType,
} from '../../../features/achievement/AchievementTypes';
import { showDangerMessage } from '../../utils/notifications/NotificationsHelper';
import { isExpired, isReleased } from './DateHelper';

const CIRCULAR_DEPENDENCY_WARNING_TIMEOUT_MS = 30_000;

/**
 * An achievement with the data inferred from it. `progressFrac` is between 0 and 1, both inclusive. `children`
 * holds the uuids of the immediate prerequisites, `descendant` those of all prerequisites (the immediate ones
 * included), and `parents` those of the achievements that list this one as an immediate prerequisite.
 */
class AchievementNode {
  public achievement: AchievementItem;
  public displayDeadline?: Date;
  public xp: number;
  public progressFrac: number;
  public status: AchievementStatus;
  public children: Set<string>;
  public descendant: Set<string>;
  public parents: Set<string>;

  constructor(achievement: AchievementItem) {
    const { deadline, prerequisiteUuids } = achievement;

    this.achievement = achievement;
    this.displayDeadline = deadline;
    this.xp = 0;
    this.progressFrac = 0;
    this.status = AchievementStatus.ACTIVE;
    this.children = new Set(prerequisiteUuids);
    this.descendant = new Set(prerequisiteUuids);
    this.parents = new Set();
  }
}

/**
 * Consumes achievements and goals and infers the props the UI needs. It assigns the new UUIDs of
 * AchievementItem and AchievementGoal.
 */
class AchievementInferencer {
  private nodeList: Map<string, AchievementNode> = new Map(); // key = achievementUuid, value = AchievementNode
  private goalList: Map<string, AchievementGoal> = new Map(); // key = goalUuid, value = AchievementGoal
  private textToUuid: Map<string, string> = new Map(); // key = goalText, value = goalUuid
  private titleToUuid: Map<string, string> = new Map(); // key = achievementTitle, value = achievementUuid
  private achievementsToDelete: string[] = [];
  private goalsToDelete: string[] = [];

  constructor(achievements: AchievementItem[], goals: AchievementGoal[]) {
    this.nodeList = this.constructNodeList(achievements);
    this.goalList = this.constructGoalList(goals);
    this.processNodes();
    this.processGoals();
  }

  /** Returned by the getters when the goal is not in the goalList. */
  private invalidGoal: AchievementGoal = {
    uuid: 'invalid',
    text: 'invalid',
    achievementUuids: [],
    meta: { type: GoalType.MANUAL, targetCount: 0 },
    count: 0,
    targetCount: 0,
    completed: false,
  };

  /** Returned by the getters when the achievement is not in the nodeList. */
  private invalidAchievement: AchievementItem = {
    uuid: 'invalid',
    title: 'invalid',
    xp: 0,
    isVariableXp: false,
    deadline: undefined,
    release: undefined,
    isTask: false,
    position: 0,
    prerequisiteUuids: [],
    goalUuids: [],
    cardBackground: 'invalid',
    view: { coverImage: 'invalid', description: 'invalid', completionText: 'invalid' },
  };

  public getAllAchievements() {
    return [...this.nodeList.values()].map(node => node.achievement);
  }

  public getAllReleasedAchievements() {
    return [...this.nodeList.values()]
      .filter(node => node.status !== AchievementStatus.UNRELEASED)
      .map(node => node.achievement);
  }

  public getAllCompletedAchievements() {
    return [...this.nodeList.values()]
      .filter(node => node.status === AchievementStatus.COMPLETED)
      .map(node => node.achievement);
  }

  public getAllAchievementUuids() {
    return [...this.nodeList.keys()];
  }

  public getAllGoals() {
    return [...this.goalList.values()];
  }

  public getAllGoalUuids() {
    return [...this.goalList.keys()];
  }

  public hasAchievement(uuid: string) {
    return this.nodeList.has(uuid);
  }

  public isPrerequisite(uuid: string) {
    const node = this.nodeList.get(uuid);
    return node ? node.parents.size > 0 : false;
  }

  /** Returns an invalid achievement item if the achievement is not in the map. */
  public getAchievement(uuid: string) {
    const node = this.nodeList.get(uuid);
    return node ? node.achievement : this.invalidAchievement;
  }

  public hasGoal(uuid: string) {
    return this.goalList.has(uuid);
  }

  /** Returns an invalid goal if the goal is not in the map. */
  public getGoal(uuid: string) {
    return this.goalList.get(uuid) || this.invalidGoal;
  }

  public getGoalDefinition(uuid: string) {
    return this.getGoal(uuid) as GoalDefinition;
  }

  public getGoalProgress(uuid: string) {
    return this.getGoal(uuid) as GoalProgress;
  }

  public getAchievementPositionByUuid(uuid: string) {
    return this.getAchievement(uuid).position;
  }

  public getAchievementsToDelete() {
    return this.achievementsToDelete;
  }

  public getGoalsToDelete() {
    return this.goalsToDelete;
  }

  /**
   * Resets the array so the same achievement/goal is not deleted twice
   */
  public resetToDelete() {
    this.achievementsToDelete = [];
    this.goalsToDelete = [];
  }

  public getAchievementsByGoal(goalUuid: string) {
    return this.getGoal(goalUuid).achievementUuids;
  }

  public listSortedAchievementUuids() {
    return this.getAllAchievements()
      .sort((a, b) => a.position - b.position)
      .map(achievement => achievement.uuid);
  }

  public isInvalidGoal(goal: AchievementGoal) {
    return goal === this.invalidGoal;
  }

  public isInvalidAchievement(achievement: AchievementItem) {
    return achievement === this.invalidAchievement;
  }

  /** Assigns a new unique uuid, overwriting `achievement.uuid`, and returns it. */
  public insertAchievement(achievement: AchievementItem) {
    let newUuid = v4();
    while (this.nodeList.has(newUuid)) {
      newUuid = v4();
    }

    achievement.uuid = newUuid;

    this.nodeList.set(newUuid, new AchievementNode(achievement));

    this.processNodes();
    this.normalizePositions(achievement.uuid, achievement.position);
    return newUuid;
  }

  /** Inserts the achievement under its own uuid and returns it. For assessment achievements added on the fly. */
  public insertFakeAchievement(achievement: AchievementItem) {
    this.nodeList.set(achievement.uuid, new AchievementNode(achievement));

    this.processNodes();
    this.normalizePositions(achievement.uuid, achievement.position);

    return achievement.uuid;
  }

  /** Assigns a new unique uuid, overwriting `definition.uuid`, and returns it. */
  public insertGoalDefinition(definition: GoalDefinition) {
    let newUuid = v4();
    while (this.goalList.has(newUuid)) {
      newUuid = v4();
    }

    definition.uuid = newUuid;
    this.goalList.set(newUuid, { ...definition, ...defaultGoalProgress });

    this.processGoals();

    return newUuid;
  }

  /** Inserts the goal under its own uuid, marked completed or not, and returns it. For assessment goals added on the fly. */
  public insertFakeGoalDefinition(definition: GoalDefinition, complete: boolean) {
    if (complete) {
      this.goalList.set(definition.uuid, {
        ...definition,
        count: 1,
        targetCount: 1,
        completed: true,
      });
    } else {
      this.goalList.set(definition.uuid, {
        ...definition,
        count: 0,
        targetCount: 1,
        completed: false,
      });
    }

    this.processGoals();

    return definition.uuid;
  }

  public modifyAchievement(achievement: AchievementItem) {
    this.nodeList.set(achievement.uuid, new AchievementNode(achievement));

    this.processNodes();
    this.normalizePositions(achievement.uuid, achievement.position);
  }

  public modifyGoalDefinition(definition: GoalDefinition) {
    this.goalList.set(definition.uuid, { ...definition, ...defaultGoalProgress });

    this.processNodes();
    this.processGoals();
  }

  public modifyGoalProgress(progress: GoalProgress) {
    const goal = this.getGoal(progress.uuid);
    if (this.isInvalidGoal(goal)) {
      return;
    }
    this.goalList.set(progress.uuid, { ...goal, ...progress });

    const achievementUuids = goal.achievementUuids;
    for (const uuid in achievementUuids) {
      const node = this.nodeList.get(uuid);
      if (node) {
        this.generateXp(node);
        this.generateProgressFrac(node);
        this.generateStatus(node);
      }
    }
  }

  public removeAchievement(targetUuid: string) {
    const hasTarget = (node: AchievementNode) => node.children.has(targetUuid);

    const sanitizeNode = (node: AchievementNode) => {
      const newPrerequisiteUuids = node.achievement.prerequisiteUuids.filter(
        uuid => uuid !== targetUuid,
      );
      node.achievement.prerequisiteUuids = newPrerequisiteUuids;

      return new AchievementNode(node.achievement);
    };

    this.nodeList.delete(targetUuid);
    this.nodeList.forEach((node, uuid) => {
      if (hasTarget(node)) {
        this.nodeList.set(uuid, sanitizeNode(node));
      }
    });

    this.achievementsToDelete.push(targetUuid);

    this.processNodes();
    this.normalizePositions();
  }

  public removeGoalDefinition(targetUuid: string) {
    const findTargetIndex = (node: AchievementNode) =>
      node.achievement.goalUuids.findIndex(uuid => uuid === targetUuid);

    const sanitizeNode = (node: AchievementNode) => {
      const targetIndex = findTargetIndex(node);
      if (targetIndex !== -1) {
        node.achievement.goalUuids.splice(targetIndex, 1);
      }
    };

    this.goalList.delete(targetUuid);
    this.nodeList.forEach(node => sanitizeNode(node));

    this.goalsToDelete.push(targetUuid);

    this.processNodes();
    this.processGoals();
  }

  /**
   * Returns an array of achievementUuid that isTask or is completed
   */
  public listTaskUuids() {
    return this.getAllAchievements()
      .filter(achievement => achievement.isTask || this.isCompleted(achievement))
      .map(task => task.uuid);
  }

  /**
   * Returns an array of achievementId that isTask or is completed sorted by position
   */
  public listSortedTaskUuids() {
    return this.getAllAchievements()
      .filter(achievement => achievement.isTask || this.isCompleted(achievement))
      .sort((taskA, taskB) => taskA.position - taskB.position)
      .map(sortedTask => sortedTask.uuid);
  }

  /**
   * Returns an array of achievementId that isTask or is completed sorted by position
   */
  public listSortedReleasedTaskUuids() {
    return this.getAllReleasedAchievements()
      .filter(achievement => achievement.isTask || this.isCompleted(achievement))
      .sort((taskA, taskB) => taskA.position - taskB.position)
      .map(sortedTask => sortedTask.uuid);
  }

  /**
   * Returns an array of achievementId sorted by position
   */
  public listAllSortedAchievementUuids() {
    return this.getAllAchievements()
      .sort((taskA, taskB) => taskA.position - taskB.position)
      .map(sortedTask => sortedTask.uuid);
  }

  /**
   * Whether an achievement is completed.
   *
   * NOTE: A `completed` property on each achievement would be more efficient.
   */
  public isCompleted(achievement: AchievementItem) {
    const goalLength = achievement.goalUuids.length;
    const prereqLength = achievement.prerequisiteUuids.length;

    // an achievement with no goals and prerequisites should not be considered complete
    if (goalLength === 0 && prereqLength === 0) {
      return false;
    }

    for (let i = 0; i < goalLength; i++) {
      if (!this.getGoal(achievement.goalUuids[i]).completed) {
        return false;
      }
    }
    for (let i = 0; i < prereqLength; i++) {
      if (!this.isCompleted(this.getAchievement(achievement.prerequisiteUuids[i]))) {
        return false;
      }
    }
    return true;
  }

  public listGoals(uuid: string) {
    const { goalUuids } = this.getAchievement(uuid);
    return goalUuids.map(goalUuid => this.getGoal(goalUuid));
  }

  public listPrerequisiteGoals(uuid: string) {
    const childGoalUuids: string[] = [];
    for (const childUuid of this.getImmediateChildren(uuid)) {
      const { goalUuids } = this.getAchievement(childUuid);
      goalUuids.forEach(goalUuid => childGoalUuids.push(goalUuid));
    }

    return childGoalUuids.map(goalUuid => this.getGoal(goalUuid));
  }

  public getUuidByText(text: string) {
    return this.textToUuid.get(text);
  }

  public getTextByUuid(uuid: string) {
    return this.getGoal(uuid).text;
  }

  public getUuidByTitle(title: string) {
    return this.titleToUuid.get(title);
  }

  public getTitleByUuid(uuid: string) {
    return this.getAchievement(uuid).title;
  }

  public getAchievementXp(uuid: string) {
    const achievement = this.getAchievement(uuid);
    if (achievement.isVariableXp) {
      return this.listGoals(achievement.uuid).reduce((xp, goal) => xp + goal.count, 0);
    } else {
      return achievement.xp;
    }
  }

  public getTotalXp() {
    return this.getAllCompletedAchievements().reduce(
      (totalXp, achievement) => totalXp + this.getAchievementXp(achievement.uuid),
      0,
    );
  }

  public getProgressFrac(uuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.progressFrac : 0;
  }

  public getStatus(uuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.status : AchievementStatus.ACTIVE;
  }

  public getDisplayDeadline(uuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.displayDeadline : undefined;
  }

  public isImmediateChild(uuid: string, childUuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.children.has(childUuid) : false;
  }

  public getImmediateChildren(uuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.children : new Set<string>();
  }

  public isDescendant(uuid: string, childUuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.descendant.has(childUuid) : false;
  }

  public getDescendants(uuid: string) {
    return this.nodeList.has(uuid) ? this.nodeList.get(uuid)!.descendant : new Set<string>();
  }

  /**
   * Returns the total XP of the achievement and all its descendants
   *
   * @param uuid Achievement uuid
   */
  public getDescendantXp(uuid: string) {
    let totalXp = this.getAchievementXp(uuid);

    this.getDescendants(uuid).forEach(descendantUuid => {
      if (this.isCompleted(this.getAchievement(descendantUuid))) {
        totalXp += this.getAchievementXp(descendantUuid);
      }
    });

    return totalXp;
  }

  /**
   * Returns a list of achievementUuid that may be a prerequisite of the achievement
   *
   * @param uuid Achievement Uuid
   */
  public listAvailablePrerequisiteUuids(uuid: string) {
    return this.getAllAchievementUuids().filter(
      target =>
        target !== uuid && !this.isDescendant(uuid, target) && !this.isDescendant(target, uuid),
    );
  }

  /**
   * Recalculates the AchievementNode data of each achievements, O(N) operation
   */
  private processNodes() {
    this.titleToUuid = new Map();

    this.nodeList.forEach(node => {
      const { title, uuid } = node.achievement;
      this.titleToUuid.set(title, uuid);

      node.achievement.prerequisiteUuids = uniq(node.achievement.prerequisiteUuids);
      node.achievement.goalUuids = uniq(node.achievement.goalUuids);

      this.generateParentReference(node);
      this.generateDescendant(node);
      this.generateDisplayDeadline(node);
      this.generateXp(node);
      this.generateProgressFrac(node);
      this.generateStatus(node);
    });
  }

  private processGoals() {
    this.textToUuid = new Map();

    this.goalList.forEach(goal => {
      const { text, uuid } = goal;
      this.textToUuid.set(text, uuid);
      goal.achievementUuids = uniq(goal.achievementUuids);
    });
  }

  private constructNodeList(achievements: AchievementItem[]) {
    const nodeList = new Map<string, AchievementNode>();
    achievements.forEach(achievement =>
      nodeList.set(achievement.uuid, new AchievementNode(cloneDeep(achievement))),
    );
    return nodeList;
  }

  private constructGoalList(goals: AchievementGoal[]) {
    const goalList = new Map<string, AchievementGoal>();
    goals.forEach(goal => goalList.set(goal.uuid, cloneDeep(goal)));
    return goalList;
  }

  private generateParentReference(node: AchievementNode) {
    for (const childUuid of node.children) {
      this.nodeList.get(childUuid)?.parents.add(node.achievement.uuid);
    }
  }

  /**
   * Recursively append grandchildren's uuid to children, O(N) operation
   *
   * @param node the AchievementNode
   */
  private generateDescendant(node: AchievementNode) {
    for (const childUuid of node.descendant) {
      if (childUuid === node.achievement.uuid) {
        const { title } = node.achievement;
        // Note: not the best error handling practice, but as long as admin verifies the
        // data in AchievementPreview and do not publish new achievements with circular
        // dependency error, it should be suffice
        showDangerMessage(
          `Circular dependency detected in achievement ${title}`,
          CIRCULAR_DEPENDENCY_WARNING_TIMEOUT_MS,
        );
      }
      for (const grandchildUuid of this.getDescendants(childUuid)) {
        // Newly added grandchild is appended to the back of the set.
        node.descendant.add(grandchildUuid);
        // Hence the great grandchildren will be added when the iterator reaches there
      }
    }
  }

  /**
   * Set the node's display deadline by comparing with all descendants' deadlines
   *
   * Displays the closest unexpired deadline of all descendants. If none (e.g. descendant
   * deadlines are expired or undefined), then display the node's own deadline
   *
   * @param node the AchievementNode
   */
  private generateDisplayDeadline(node: AchievementNode) {
    const compareDeadlines = (
      displayDeadline: Date | undefined,
      currentDeadline: Date | undefined,
    ) => {
      if (currentDeadline === undefined || isExpired(currentDeadline)) {
        // currentDeadline undefined or expired, nothing change
        return displayDeadline;
      } else if (displayDeadline === undefined) {
        return currentDeadline;
      } else {
        // currentDeadline unexpired, displayDeadline may or may not expired
        // hence display the closest unexpired deadline
        return isExpired(displayDeadline) || currentDeadline < displayDeadline
          ? currentDeadline
          : displayDeadline;
      }
    };

    const descendantDeadlines: (Date | undefined)[] = [];
    for (const childUuid of node.descendant) {
      const childDeadline = this.getAchievement(childUuid).deadline;
      descendantDeadlines.push(childDeadline);
    }

    node.displayDeadline = descendantDeadlines.reduce(compareDeadlines, node.displayDeadline);
  }

  private generateXp(node: AchievementNode) {
    const { goalUuids, isVariableXp } = node.achievement;
    const allGoalsCompleted = goalUuids.reduce(
      (completion, goalUuid) => completion && this.getGoal(goalUuid).completed,
      true,
    );
    node.xp = allGoalsCompleted
      ? isVariableXp
        ? goalUuids.reduce((xp, goalUuid) => xp + this.getGoal(goalUuid).count, 0)
        : node.achievement.xp
      : 0;
  }

  private generateProgressFrac(node: AchievementNode) {
    const { goalUuids } = node.achievement;
    if (goalUuids.length === 0) {
      node.progressFrac = 0;
    } else {
      const num = goalUuids.reduce((count, goalUuid) => count + this.getGoal(goalUuid).count, 0);
      const denom = goalUuids.reduce(
        (count, goalUuid) => count + this.getGoal(goalUuid).targetCount,
        0,
      );
      node.progressFrac = Math.min(denom === 0 ? 0 : num / denom, 1);
    }
  }

  /**
   * Generates the achievement status
   *
   * AchievementStatus.COMPLETED if contains goals and all goals completed
   * AchievementStatus.ACTIVE if has at least 1 active descendant
   * AchievementStatus.EXPIRED if none of the above
   *
   * @param node the AchievementNode
   */
  private generateStatus(node: AchievementNode) {
    const achievementCompleted = this.isCompleted(node.achievement);

    const hasReleased = isReleased(node.achievement.release);
    const hasUnexpiredDeadline = !isExpired(node.displayDeadline);

    node.status = achievementCompleted
      ? AchievementStatus.COMPLETED
      : hasReleased
        ? hasUnexpiredDeadline
          ? AchievementStatus.ACTIVE
          : AchievementStatus.EXPIRED
        : AchievementStatus.UNRELEASED;
  }

  /**
   * Reassign the achievement position number without changing their orders.
   * If anchorUuid and anchorPosition is supplied, the anchor achievement is
   * guaranteed to have its position set at anchorPosition.
   *
   * @param anchorUuid anchor achievementUuid
   * @param anchorPosition anchor position
   */
  private normalizePositions(anchorUuid?: string, anchorPosition?: number) {
    let newPosition = 1;
    this.getAllAchievements()
      .filter(achievement => achievement.isTask)
      .filter(achievement => achievement.position >= 0) // force negative position tasks to show up on top
      .sort((taskA, taskB) => taskA.position - taskB.position)
      .forEach(sortedTask => (sortedTask.position = newPosition++));
    this.getAllAchievements()
      .filter(achievement => !achievement.isTask)
      .forEach(nonTask => (nonTask.position = 0));

    // If some achievement got misplaced at the anchorPosition, swap it
    // back with the anchor achievement
    if (anchorUuid && anchorPosition && anchorPosition !== 0) {
      const anchorAchievement = this.getAchievement(anchorUuid);
      const newPosition = anchorAchievement.position;
      if (newPosition !== anchorPosition) {
        const misplacedAchievement = this.getAllAchievements().find(
          achievement => achievement.position === anchorPosition,
        );
        if (misplacedAchievement) {
          misplacedAchievement.position = newPosition;
          anchorAchievement.position = anchorPosition;
        }
      }
    }
  }
}

export default AchievementInferencer;
