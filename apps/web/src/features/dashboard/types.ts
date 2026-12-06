export interface ViewScope {readonly accountId:string;readonly role:'STUDENT'|'TEACHER'|'ADMIN';readonly sessionGeneration:number;readonly requestGeneration:number;readonly signal:AbortSignal}
export interface PagePreview<T> {readonly items:readonly T[];readonly page:1;readonly pageSize:5;readonly total:number;readonly destination:string}
export interface Study {readonly id:string;readonly courseName:string;readonly groupName:string;readonly state:'ENROLLED'|'HISTORICAL';readonly periodStart:string;readonly periodEnd:string;readonly confirmedAt:string;readonly validUntil:string;readonly href:string;readonly materialsHref?:string;readonly classesHref?:string}
export interface StudentOrder {readonly id:string;readonly courseNames:readonly string[];readonly state:'RESERVED'|'EXPIRED'|'ENROLLED';readonly paymentState:'NOT_PAID'|'PENDING'|'APPLIED'|'INCIDENT';readonly expiresAt:string;readonly href:string}
export type ReadStatus='IDLE'|'SUSPENDED'|'LOADING'|'READY'|'EMPTY'|'ERROR'|'DENIED'|'DISPOSED';
export interface ReadState<T> {readonly status:ReadStatus;readonly preview?:PagePreview<T>}
export interface StudentSources {studies(scope:ViewScope):Promise<PagePreview<Study>>;orders(scope:ViewScope):Promise<PagePreview<StudentOrder>>}
export interface TeachingPreview {readonly id:string;readonly courseName:string;readonly name:string;readonly state:string;readonly periodStart:string|null;readonly periodEnd:string|null;readonly capacity:number|null;readonly schedule:readonly {dayOfWeek:number;startTime:string;endTime:string}[];readonly href:string;readonly materialsHref:string;readonly classesHref:string}
export interface TeacherSources {groups(scope:ViewScope):Promise<PagePreview<TeachingPreview>>}
export interface AdminDestination {readonly label:string;readonly href:string;readonly description:string}
/** Forma que consume el panel; la aporta el cliente de matrícula desde App. */
export interface AdminSummaryGroup {readonly groupId:string;readonly courseName:string;readonly groupName:string;readonly capacity:number;readonly reserved:number;readonly occupied:number;readonly available:number}
export interface AdminEnrollmentSummary {
  readonly evaluatedAt:string;readonly groupsTotal:number;readonly groups:readonly AdminSummaryGroup[];
  readonly reservations:{readonly active:number;readonly expiringSoon:number;readonly expiringWindowMinutes:number};
  readonly enrollments:{readonly active:number};readonly incidents:{readonly total:number;readonly withoutFollowUp:number};
}
