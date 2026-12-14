import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import type { Environment } from './infrastructure/config/environment.js';
import type { createDatabase } from './infrastructure/database/database.js';
import { PostgresSessionStore } from './modules/identity/infrastructure/session-store.js';
import { AuthorizationModule } from './modules/authorization/authorization.module.js';
import { SessionCookie } from './http/session-cookie.js';
import { HealthController, READINESS } from './http/health.controller.js';
import { PostgresRateStore } from './infrastructure/limits/rate-store.js';
import { PostgresDeliveryEligibility } from './modules/identity/infrastructure/delivery-eligibility.js';
import { DeliverPending } from './modules/mail/application/deliver-pending.js';
import { PostgresDeliveryStore } from './modules/mail/infrastructure/delivery-store.js';
import { DeliveryScheduler } from './modules/mail/infrastructure/delivery-scheduler.js';
import { createPayloadCipher } from './modules/mail/infrastructure/payload-cipher.js';
import { createSmtpTransport } from './modules/mail/infrastructure/smtp-transport.js';
import { securityEvents } from './infrastructure/logging/security-events.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { PostgresLoginStore } from './modules/identity/infrastructure/login-store.js';
import { UsersModule } from './modules/users/users.module.js';
import { PostgresUserQueries } from './modules/users/infrastructure/user-queries.js';
import { IssueActionLink } from './modules/identity/application/issue-action-link.js';
import { accessSecrets } from './modules/identity/infrastructure/credentials.js';
import { PostgresActionTokenStore } from './modules/identity/infrastructure/action-token-store.js';
import { PostgresRegistrationStore } from './modules/identity/infrastructure/registration-store.js';
import { PostgresVerificationStore } from './modules/identity/infrastructure/verification-store.js';
import { PostgresInitialPasswordStore } from './modules/identity/infrastructure/initial-password-store.js';
import { PostgresNameStore } from './modules/users/infrastructure/name-store.js';
import { PostgresAuditWriter } from './modules/audit/infrastructure/audit-writer.js';
import { PostgresAccountCreationStore } from './modules/identity/infrastructure/account-creation-store.js';
import { PostgresAccessChangeStore } from './modules/identity/infrastructure/access-change-store.js';
import { PostgresPasswordResetStore } from './modules/identity/infrastructure/password-reset-store.js';
import { AcademicOfferingModule } from './modules/academic-offering/academic-offering.module.js';
import { createAcademicCommandWriter, createPreparationStore, createPublicationStore, createLifecycleStore } from './modules/academic-offering/infrastructure/offering-store.js';
import { createAdministrativeQueries, createCatalogQueries, createPublicCatalogQueries, createTeachingQueries } from './modules/academic-offering/infrastructure/offering-queries.js';
import { withPublicCatalogCache } from './modules/academic-offering/application/queries.js';
import { PreparationCommands, PublicationCommands, LifecycleCommands } from './modules/academic-offering/application/commands.js';
import { PostgresTeachingDirectory } from './modules/users/infrastructure/teaching-directory.js';
import { createGroupCommitmentPolicy } from './modules/enrollment/infrastructure/commitments.js';
import { EnrollmentModule,RESERVATION_EXPIRATION_LIFECYCLE } from './modules/enrollment/enrollment.module.js';
import { createMercadoPagoIntegration } from './modules/enrollment/infrastructure/mercadopago-integration.js';
import { createReservationExpiration } from './modules/enrollment/infrastructure/expiration-scheduler.js';
import type { ExpirationWorker } from './modules/enrollment/infrastructure/expiration-scheduler.js';
import { EnrollmentPrices } from './modules/enrollment/application/prices.js';
import { EnrollmentFollowUps } from './modules/enrollment/application/follow-up.js';
import { createEnrollmentPriceStore,createPaymentAttempts,createIncidentFollowUpStore } from './modules/enrollment/infrastructure/enrollment-store.js';
import { createCourseReferenceParticipant, createReservationOfferingParticipant } from './modules/academic-offering/infrastructure/reservation-participant.js';
import { createEnrollmentQueries } from './modules/enrollment/infrastructure/queries.js';
import { withCatalogCache } from './modules/enrollment/infrastructure/catalog-cache.js';
import { createReservationAdmission } from './modules/enrollment/infrastructure/admission.js';
import { createReservationDispatcher } from './modules/enrollment/infrastructure/dispatch.js';
import { createMaterialsTransaction } from './infrastructure/database/materials-transaction.js';
import { createMaterialsGroupParticipant } from './modules/academic-offering/infrastructure/materials-participant.js';
import { createMaterialsEnrollmentDiscovery, createMaterialsEnrollmentParticipant } from './modules/enrollment/infrastructure/materials-participant.js';
import { createMaterialsQueries } from './modules/materials/infrastructure/material-queries.js';
import { createTransferAdmission } from './modules/materials/infrastructure/transfer-admission.js';
import { validateMaterialFile } from './modules/materials/infrastructure/file-validation.js';
import { createMaterialsUploadIntents } from './modules/materials/application/uploads.js';
import { createMaterialsUploadStore } from './modules/materials/infrastructure/uploads.js';
import { createMaterialsCompletionStore } from './modules/materials/infrastructure/material-store.js';
import { createMaterialsCommands } from './modules/materials/application/commands.js';
import { createMaterialsCommandStore } from './modules/materials/infrastructure/commands.js';
import { createContentReceiver } from './modules/materials/entrypoints/http/content-receiver.js';
import { binaryMaterialUploadId } from './infrastructure/http/materials-contract.js';
import { MaterialsModule } from './modules/materials/materials.module.js';
import { createMaterialsContentStore } from './modules/materials/infrastructure/content-store.js';
import { createClassesTransaction, createClassesMemberRevalidation } from './infrastructure/database/classes-transaction.js';
import type { ClassesCoordinator, ClassesCapabilities, ClassesPermission } from './modules/classes/application/ports.js';
import type { SessionActor } from './modules/authorization/public/session.js';
import { createClassesGroupParticipant } from './modules/academic-offering/infrastructure/classes-participant.js';
import { createClassesEnrollmentParticipant, createClassesEnrollmentDiscovery } from './modules/enrollment/infrastructure/classes-participant.js';
import { createClassAuthors } from './modules/users/infrastructure/class-authors.js';
import { createClassCommandStore } from './modules/classes/infrastructure/command-store.js';
import { createClassesQueries, createScopedClassQueries } from './modules/classes/infrastructure/class-queries.js';
import { ClassError } from './modules/classes/public/errors.js';
import { createClassesCommands } from './modules/classes/application/commands.js';
import { createClassesManagementStore, createClassSessionStore } from './modules/classes/infrastructure/class-store.js';
import { ClassesModule } from './modules/classes/classes.module.js';
import { createClassesVideo } from './modules/classes/application/video.js';
import { createClassesVideoStore, createClassVideoAccess } from './modules/classes/infrastructure/video-access.js';
import { createClassChatStore } from './modules/classes/infrastructure/chat-store.js';
import { createClassChatQueries } from './modules/classes/infrastructure/chat-queries.js';
import { createClassesChat } from './modules/classes/application/chat.js';
import { createClassesTickets } from './modules/classes/application/tickets.js';
import { createClassSocketTickets } from './modules/classes/infrastructure/socket-tickets.js';
import { createClassSocketLifecycle, CLASS_SOCKET_LIMITS } from './modules/classes/infrastructure/socket-lifecycle.js';
import { attachClassSocket } from './modules/classes/entrypoints/realtime/class-socket.js';
import type { ClassesTransaction } from './infrastructure/database/classes-transaction.js';
import type { Server as HttpServer } from 'node:http';
import { createClassModerationStore } from './modules/classes/infrastructure/moderation-store.js';
import { createClassRestrictionStore } from './modules/classes/infrastructure/restriction-store.js';
import { createClassesModeration } from './modules/classes/application/moderation.js';

export const CLASSES_FOUNDATION = 'CLASSES_FOUNDATION';
/** Shared transaction, management and authorized metadata/video reads.
 * Chat and moderation share current authority and post-commit invalidation. */
export function createClassesFoundation(_environment: Environment, pool: Parameters<typeof createClassesTransaction>[0]) {
  let gateway:ReturnType<typeof attachClassSocket>|undefined;
  const socketTickets = createClassSocketTickets();
  const sessions = new PostgresSessionStore(pool,{activityRefreshMs:_environment.sessionActivityRefreshMs??0});
  const rawTransaction = createClassesTransaction(pool, {
    revalidateLockedAccount: sessions.revalidateLockedAccount.bind(sessions),
    reconfirmInTransaction: sessions.reconfirmInTransaction.bind(sessions),
    offering: client => createClassesGroupParticipant(client, new PostgresTeachingDirectory(client)),
    enrollment: createClassesEnrollmentParticipant,
    enrollmentDiscovery: createClassesEnrollmentDiscovery,
    authors: (client, assertActive, ids) => createClassAuthors(client, {
      assertReferences(requested) { assertActive(); if (requested.some(id => !ids.includes(id))) throw new ClassError('FORBIDDEN'); },
      async use(operation) { assertActive(); const result = await operation(); assertActive(); return result; },
    }),
  });
  const transaction:ClassesTransaction=async(actor,permission,target,mode,apply)=>{
    const result=await rawTransaction(actor,permission,target,mode,apply);
    // The underlying account transaction has committed before this point.
    // Lost notices never alter a durable result; passive delta polling repairs them.
    if(mode!=='READ'&&result&&typeof result==='object'&&'command'in result&&result.command&&typeof result.command==='object'
      &&'replayed'in result.command&&!result.command.replayed&&'result'in result.command&&result.command.result==='APPLIED'){
      const id=target.kind==='CLASS'?target.id:target.kind==='STUDENT'?target.classId:'resource'in result&&result.resource&&typeof result.resource==='object'
        &&'id'in result.resource&&typeof result.resource.id==='string'?result.resource.id:undefined;
      if(id)try{gateway?.changed(id);}catch{/* committed; polling remains authoritative */}
    }
    return result;
  };
  const run: ClassesCoordinator['run'] = (actor, permission, target, mode, apply) => transaction(actor, permission, target, mode, async context => {
    const store = createClassSessionStore(context);
    const queries = createScopedClassQueries(context);
    const capabilities: ClassesCapabilities = Object.freeze({ decision: context.decision,
      queries: Object.freeze({ groups: queries.groups, group: queries.group, sessions: queries.sessions, session: queries.session, command: store.command }),
      commands: store.commands,
      chat: Object.freeze({ send: createClassChatStore(context).send, ...createClassChatQueries(context) }),
      moderation: Object.freeze({ ...createClassModerationStore(context), mute: createClassRestrictionStore(context).mute, unmute: createClassRestrictionStore(context).unmute }),
      video: createClassVideoAccess(context), audit: createClassCommandStore(context).audit });
    return apply(capabilities);
  });
  const memberRevalidation=createClassesMemberRevalidation(pool,{
    revalidateManyInTransaction: sessions.revalidateManyInTransaction.bind(sessions),
    offering: client => createClassesGroupParticipant(client, new PostgresTeachingDirectory(client)),
    enrollment: createClassesEnrollmentParticipant,
  });
  const permissionOf=(actor:SessionActor):ClassesPermission=>actor.role==='ADMIN'?'classes:manage-all':actor.role==='TEACHER'?'classes:manage-own':'classes:participate-enrolled';
  const cookie=new SessionCookie(_environment);
  const sockets=createClassSocketLifecycle({
    async authenticate(request){const secret=cookie.read(request.headers.cookie);return secret?sessions.lookup(secret):null;},
    authorize(actor,id){return run(actor,actor.role==='ADMIN'?'classes:manage-all':actor.role==='TEACHER'?'classes:manage-own':'classes:participate-enrolled',
      {kind:'CLASS',id},'READ',async c=>{
        const view=await c.queries.session(id),group=await c.queries.group(view.groupId);
        if('state'in group&&group.state==='CANCELLED'||!['LIVE','FINISHED'].includes(view.state))throw new ClassError('NOT_FOUND');
        return c.decision.at;
      });},
    authorizeMany(id,actors){return memberRevalidation(id,actors.map(actor=>({actor,permission:permissionOf(actor)})));},
    consume:socketTickets.consume,
  },_environment.classes??CLASS_SOCKET_LIMITS);
  let stopped=false,closing:Promise<void>|undefined;
  const socketRuntime=Object.freeze({
    start(server:HttpServer){if(stopped||gateway)return;gateway=attachClassSocket(server,_environment.appOrigin,sockets.admission);sockets.start();},
    close(){if(closing)return closing;stopped=true;sockets.stopAdmission();closing=(async()=>{await gateway?.close();await sockets.close();})();return closing;},
  });
  return Object.freeze({ run, transaction, queries: createClassesQueries(transaction), management: createClassesCommands(createClassesManagementStore(transaction)),
    video: createClassesVideo(createClassesVideoStore(transaction)), chat: createClassesChat({ run }), moderation: createClassesModeration({ run }),
    tickets: createClassesTickets({ run }, socketTickets), socketTickets, socketRuntime });
}

export const MATERIALS_FOUNDATION = 'MATERIALS_FOUNDATION';
/** Real materials capabilities, shared by the HTTP module and infrastructure probes. */
export function createMaterialsFoundation(environment: Environment, pool: Parameters<typeof createMaterialsTransaction>[0]) {
  const sessions = new PostgresSessionStore(pool,{activityRefreshMs:environment.sessionActivityRefreshMs??0});
  const run = createMaterialsTransaction(pool, { revalidateInTransaction: sessions.revalidateInTransaction.bind(sessions) },
    client => createMaterialsGroupParticipant(client, new PostgresTeachingDirectory(client)),
    { discover: createMaterialsEnrollmentDiscovery, access: createMaterialsEnrollmentParticipant });
  const limits = environment.materials ?? { transferLimit: 2, actorTransferLimit: 1, uploadTimeoutMs: 60000 };
  const transfers = createTransferAdmission(limits);
  const uploads = createMaterialsUploadIntents(createMaterialsUploadStore(run), createMaterialsCompletionStore(run));
  return Object.freeze({ run, queries: createMaterialsQueries(run), transfers, limits, validateFile: validateMaterialFile, uploads,
    readContent: createMaterialsContentStore(run, transfers),
    commands: createMaterialsCommands(createMaterialsCommandStore(run)),
    receiveContent: createContentReceiver({ uploads, admission: transfers, timeoutMs: limits.uploadTimeoutMs, match: binaryMaterialUploadId }) });
}

export const RESERVATION_DISPATCH_LIFECYCLE='RESERVATION_DISPATCH_LIFECYCLE';

// Raíz de composición del único proceso. Los módulos funcionales se añadirán al necesitarlos.
@Module({})
export class AppModule {
  static forRoot(environment: Environment, database: Pick<ReturnType<typeof createDatabase>, 'pool' | 'close'>): DynamicModule {
    const rates = new PostgresRateStore(database.pool, environment.rateHmacKey);
    const sessions=new PostgresSessionStore(database.pool,{activityRefreshMs:environment.sessionActivityRefreshMs??0});const cookie=new SessionCookie(environment);
    const academicAuthorization = { revalidateInTransaction: sessions.revalidateInTransaction.bind(sessions) };
    const dispatcher=createReservationDispatcher(database.pool,academicAuthorization,createReservationOfferingParticipant);
    const academicWriter = createAcademicCommandWriter(database.pool, academicAuthorization, { commitments: createGroupCommitmentPolicy });
    const mutations={authorization:sessions,audit:new PostgresAuditWriter()};
    const cipher=createPayloadCipher(environment);
    const links=new IssueActionLink(new PostgresActionTokenStore(database.pool),rates,accessSecrets,cipher,environment.appOrigin);
    const deliveries = new DeliverPending(new PostgresDeliveryStore(database.pool, rates),
      new PostgresDeliveryEligibility(database.pool), cipher, createSmtpTransport(environment));
    const materials = createMaterialsFoundation(environment, database.pool);
    const classes = createClassesFoundation(environment, database.pool);
    const mercadoPago=environment.mercadoPagoSandbox?createMercadoPagoIntegration(database.pool,academicAuthorization,
      createReservationOfferingParticipant,environment.mercadoPagoSandbox):undefined;
    return { module: AppModule,
      imports: [AuthorizationModule.forRoot(sessions,cookie),
        ClassesModule.forRoot(classes.management, classes.queries, classes.video, classes.chat, classes.tickets, classes.moderation, classes.socketRuntime),
        MaterialsModule.forRoot(materials, materials.receiveContent, materials.readContent),
        EnrollmentModule.forRoot(new EnrollmentPrices(createEnrollmentPriceStore(database.pool,academicAuthorization,createCourseReferenceParticipant)),
          withCatalogCache(createEnrollmentQueries(database.pool,academicAuthorization,createReservationOfferingParticipant),environment.enrollmentCatalogCacheMs??0),createReservationAdmission(database.pool,academicAuthorization,createReservationOfferingParticipant),
          new EnrollmentFollowUps(createIncidentFollowUpStore(database.pool,academicAuthorization,createReservationOfferingParticipant)),
          (gateway,configuration)=>createPaymentAttempts(database.pool,academicAuthorization,createReservationOfferingParticipant,gateway,configuration),
          createReservationExpiration(database.pool,createReservationOfferingParticipant),mercadoPago),
        IdentityModule.forRoot(new PostgresLoginStore(database.pool),rates,sessions,cookie,
          new PostgresRegistrationStore(database.pool),links,new PostgresVerificationStore(database.pool),new PostgresInitialPasswordStore(database.pool),
          new PostgresAccountCreationStore(database.pool,mutations),new PostgresAccessChangeStore(database.pool,mutations),
          new PostgresPasswordResetStore(database.pool)),
        UsersModule.forRoot(new PostgresUserQueries(database.pool),
          new PostgresNameStore(database.pool,mutations)),
        AcademicOfferingModule.forRoot(academicWriter, new PostgresTeachingDirectory(database.pool), {
          commands: new PreparationCommands(createPreparationStore(database.pool, academicAuthorization, academicWriter)),
          queries: createAdministrativeQueries(database.pool, sessions),
          publication: new PublicationCommands(createPublicationStore(database.pool, academicAuthorization, academicWriter)),
          lifecycle: new LifecycleCommands(createLifecycleStore(database.pool, academicAuthorization, academicWriter)),
          catalog: createCatalogQueries(database.pool, sessions),
          teaching: createTeachingQueries(database.pool, sessions),
          publicCatalog: withPublicCatalogCache(createPublicCatalogQueries(database.pool), environment.enrollmentCatalogCacheMs ?? 0),
        })],
      controllers: [HealthController], providers: [
        { provide: MATERIALS_FOUNDATION, useValue: materials },
        { provide: CLASSES_FOUNDATION, useValue: classes },
        { provide: 'SECURITY_LOG_LIFECYCLE', useValue: securityEvents },
        { provide: 'MAIL_DELIVERY_SCHEDULER', useValue: new DeliveryScheduler(deliveries) },
        { provide: RESERVATION_DISPATCH_LIFECYCLE, useValue: {
          onApplicationBootstrap: () => dispatcher.start(),
          // Nest completa esta fase antes de DATABASE_LIFECYCLE.onApplicationShutdown.
          beforeApplicationShutdown: () => dispatcher.stop(),
        } },
        { provide: READINESS, inject:[RESERVATION_EXPIRATION_LIFECYCLE],useFactory:(expiration:Partial<ExpirationWorker>)=>({
          async check() { expiration.assertHealthy?.();await database.pool.query('SELECT 1'); },
        }) },
        { provide: 'DATABASE_LIFECYCLE', useValue: { onApplicationShutdown: () => database.close() } },
      ] };
  }
}
