import { json, databaseUnavailable, methodNotAllowed } from "./_lib/http.js";
import { getSessionUser, isOwnerAccount, sameOrigin } from "./_lib/session-auth.js";
import { createAuditEventId } from "./_lib/audit.js";

const fail=(code,message,status=400)=>json({error:{code,message}},status);
const now=()=>new Date().toISOString();
const platforms=new Set(["youtube","twitch","other"]);
const statuses=new Set(["draft","scheduled","live","ended","cancelled"]);

function validStreamUrl(value,platform){
  try{
    const url=new URL(String(value||"").trim());
    if(url.protocol!=="https:"||url.username||url.password||String(value||"").length>2048)return false;
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    if(platform==="youtube")return host==="youtube.com"||host==="youtu.be"||host==="youtube-nocookie.com";
    if(platform==="twitch")return host==="twitch.tv"||host==="player.twitch.tv";
    return host.length>3;
  }catch{return false}
}
async function tournamentAccess(db,user,tournament,env){
  const owner=user.roles.includes("administrator")&&isOwnerAccount(user,env);
  const staff=await db.prepare("SELECT staff_role FROM tournament_staff WHERE tournament_id=? AND user_id=? LIMIT 1")
    .bind(tournament.id,user.id).first().catch(()=>null);
  return {
    can_manage:owner||String(tournament.organizer_id)===String(user.id)||["organizer","admin"].includes(staff?.staff_role),
    can_commentate:staff?.staff_role==="commentator"
  };
}
async function broadcastAccess(db,user,broadcast,env){
  const tournament=await db.prepare("SELECT id,title,status,published_at,organizer_id FROM tournaments WHERE id=? LIMIT 1").bind(broadcast.tournament_id).first();
  if(!tournament)return {tournament:null,permissions:{can_manage:false,can_commentate:false}};
  const permissions=user?await tournamentAccess(db,user,tournament,env):{can_manage:false,can_commentate:false};
  if(permissions.can_commentate&&broadcast.commentator_user_id&&String(broadcast.commentator_user_id)!==String(user.id))permissions.can_commentate=false;
  return {tournament,permissions};
}

export async function onRequestGet({request,env}){
  if(!env.DB)return databaseUnavailable();
  const url=new URL(request.url),tournamentId=url.searchParams.get("tournament_id");
  const auth=await getSessionUser(request,env);
  const user=auth.user||null;
  try{
    let query="SELECT b.*,t.title AS tournament_title,t.status AS tournament_status,t.published_at AS tournament_published_at,t.organizer_id,u.display_name AS commentator_name FROM tournament_broadcasts b JOIN tournaments t ON t.id=b.tournament_id LEFT JOIN users u ON u.id=b.commentator_user_id WHERE t.published_at IS NOT NULL AND t.status!='draft'";
    const values=[];
    if(tournamentId){query+=" AND b.tournament_id=?";values.push(tournamentId)}
    query+=" ORDER BY CASE b.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'ended' THEN 2 ELSE 3 END,b.scheduled_at ASC,b.id DESC LIMIT 100";
    const {results}=await env.DB.prepare(query).bind(...values).all();
    const data=[];
    for(const row of results||[]){
      const {permissions}=await broadcastAccess(env.DB,user,row,env);
      const visible=row.status!=="draft"&&row.status!=="cancelled"||permissions.can_manage||permissions.can_commentate;
      if(!visible)continue;
      data.push({...row,can_manage:permissions.can_manage,can_commentate:permissions.can_commentate});
    }
    let manageable_tournaments=[];
    if(user){
      const {results:all}=await env.DB.prepare("SELECT id,title,status,published_at,organizer_id FROM tournaments WHERE published_at IS NOT NULL AND status IN ('published','active') ORDER BY starts_at ASC,id DESC LIMIT 100").all();
      for(const t of all||[]){
        const p=await tournamentAccess(env.DB,user,t,env);
        if(p.can_manage){
          const {results:commentators}=await env.DB.prepare("SELECT s.user_id,u.display_name,u.email FROM tournament_staff s JOIN users u ON u.id=s.user_id WHERE s.tournament_id=? AND s.staff_role='commentator' ORDER BY u.display_name,u.email").bind(t.id).all();
          manageable_tournaments.push({id:t.id,title:t.title,commentators:commentators||[]});
        }
      }
    }
    return json({data,manageable_tournaments},200,{"Cache-Control":"no-store"});
  }catch(error){
    console.error("MERCY broadcasts read failed:",error);
    return fail("BROADCASTS_READ_FAILED","Не удалось загрузить эфиры турниров.",500);
  }
}

export async function onRequestPost({request,env}){
  if(!env.DB)return databaseUnavailable();
  if(!request.headers.get("origin")||!sameOrigin(request,env))return fail("ORIGIN_REJECTED","Запрос отклонён.",403);
  const auth=await getSessionUser(request,env);
  if(auth.error)return auth.error;
  if(!auth.user)return fail("UNAUTHORIZED","Войди в аккаунт.",401);
  let body;
  try{body=await request.json()}catch{return fail("INVALID_JSON","Некорректный JSON.")}
  const action=String(body.action||"");
  try{
    if(action==="create"){
      const tournamentId=String(body.tournament_id||"").trim();
      const tournament=await env.DB.prepare("SELECT id,title,status,published_at,organizer_id FROM tournaments WHERE id=? LIMIT 1").bind(tournamentId).first();
      if(!tournament)return fail("TOURNAMENT_NOT_FOUND","Турнир не найден.",404);
      const permissions=await tournamentAccess(env.DB,auth.user,tournament,env);
      if(!permissions.can_manage)return fail("BROADCAST_MANAGER_REQUIRED","Создавать эфиры может организатор турнира.",403);
      if(!tournament.published_at||!["published","active"].includes(tournament.status))return fail("TOURNAMENT_NOT_ACTIVE","Эфир можно создать только для опубликованного турнира.",409);
      const title=String(body.title||"").trim().slice(0,120),platform=String(body.platform||"youtube"),streamUrl=String(body.stream_url||"").trim();
      let scheduledAt=null;
      if(body.scheduled_at){const scheduledDate=new Date(body.scheduled_at);if(Number.isNaN(scheduledDate.getTime()))return fail("INVALID_SCHEDULE","Укажи корректную дату и время эфира.");scheduledAt=scheduledDate.toISOString();}
      if(title.length<2)return fail("INVALID_TITLE","Укажи название эфира.");
      if(!platforms.has(platform)||!validStreamUrl(streamUrl,platform))return fail("INVALID_STREAM_URL","Проверь платформу и HTTPS-ссылку на трансляцию.");
      const commentatorId=body.commentator_user_id?String(body.commentator_user_id):null;
      if(commentatorId){
        const assigned=await env.DB.prepare("SELECT 1 FROM tournament_staff WHERE tournament_id=? AND user_id=? AND staff_role='commentator'").bind(tournamentId,commentatorId).first();
        if(!assigned)return fail("COMMENTATOR_NOT_ASSIGNED","Сначала назначь этого пользователя комментатором турнира.",409);
      }
      const timestamp=now();
      const inserted=await env.DB.prepare("INSERT INTO tournament_broadcasts (tournament_id,title,platform,stream_url,scheduled_at,status,commentator_user_id,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'scheduled',?,?,?,?)")
        .bind(tournamentId,title,platform,streamUrl,scheduledAt,commentatorId,auth.user.id,timestamp,timestamp).run();
      const id=Number(inserted.meta?.last_row_id);
      await env.DB.prepare("INSERT INTO audit_events (id,actor_id,action,entity_type,entity_id,after_json) VALUES (?,?,'broadcast_created','broadcast',?,?)")
        .bind(await createAuditEventId(env.DB),auth.user.id,String(id),JSON.stringify({tournament_id:tournamentId,title,platform,status:"scheduled",commentator_user_id:commentatorId})).run();
      if(commentatorId)await env.DB.prepare("INSERT INTO notifications (user_id,type,title,message,link,entity_type,entity_id) VALUES (?,'broadcast_assignment','Тебя назначили комментатором',?,'/#/broadcasts','broadcast',?)").bind(commentatorId,"Тебе назначили эфир «"+title+"». Открой раздел трансляций.",String(id)).run();
      return json({data:{id,tournament_id:tournamentId,title,platform,stream_url:streamUrl,scheduled_at:scheduledAt,status:"scheduled",commentator_user_id:commentatorId}},201);
    }
    if(action==="update"){
      const id=String(body.id||"").trim();
      const before=await env.DB.prepare("SELECT b.*,t.title AS tournament_title,t.status AS tournament_status,t.published_at,t.organizer_id FROM tournament_broadcasts b JOIN tournaments t ON t.id=b.tournament_id WHERE b.id=? LIMIT 1").bind(id).first();
      if(!before)return fail("BROADCAST_NOT_FOUND","Эфир не найден.",404);
      const permissions=await tournamentAccess(env.DB,auth.user,before,env);
      if(permissions.can_commentate&&before.commentator_user_id&&String(before.commentator_user_id)!==String(auth.user.id))permissions.can_commentate=false;
      if(!permissions.can_manage&&!permissions.can_commentate)return fail("BROADCAST_ACCESS_DENIED","Нет доступа к этому эфиру.",403);
      const commentatorOnly=!permissions.can_manage;
      const title=commentatorOnly?before.title:String(body.title??before.title).trim().slice(0,120);
      const platform=commentatorOnly?before.platform:String(body.platform??before.platform);
      const streamUrl=String(body.stream_url??before.stream_url).trim();
      const status=String(body.status??before.status);
      let scheduledAt=before.scheduled_at;
      if(!commentatorOnly&&body.scheduled_at!==undefined){
        if(!body.scheduled_at)scheduledAt=null;
        else{const scheduledDate=new Date(body.scheduled_at);if(Number.isNaN(scheduledDate.getTime()))return fail("INVALID_SCHEDULE","Укажи корректную дату и время эфира.");scheduledAt=scheduledDate.toISOString();}
      }
      if(commentatorOnly&&body.commentator_user_id!==undefined)return fail("COMMENTATOR_SCOPE","Комментатор не может менять назначение персонала.",403);
      if(commentatorOnly&&!["live","ended","scheduled"].includes(status))return fail("COMMENTATOR_SCOPE","Комментатор может начать, завершить или вернуть эфир в расписание.",403);
      if(title.length<2||!platforms.has(platform)||!statuses.has(status)||!validStreamUrl(streamUrl,platform))return fail("INVALID_BROADCAST","Проверь название, платформу, статус и HTTPS-ссылку.");
      let commentatorId=before.commentator_user_id;
      if(!commentatorOnly&&body.commentator_user_id!==undefined){
        commentatorId=body.commentator_user_id?String(body.commentator_user_id):null;
        if(commentatorId){
          const assigned=await env.DB.prepare("SELECT 1 FROM tournament_staff WHERE tournament_id=? AND user_id=? AND staff_role='commentator'").bind(before.tournament_id,commentatorId).first();
          if(!assigned)return fail("COMMENTATOR_NOT_ASSIGNED","Пользователь не назначен комментатором этого турнира.",409);
        }
      }
      const timestamp=now();
      await env.DB.prepare("UPDATE tournament_broadcasts SET title=?,platform=?,stream_url=?,scheduled_at=?,status=?,commentator_user_id=?,updated_at=? WHERE id=?")
        .bind(title,platform,streamUrl,scheduledAt,status,commentatorId,timestamp,id).run();
      if(commentatorId&&String(commentatorId)!==String(before.commentator_user_id||""))await env.DB.prepare("INSERT INTO notifications (user_id,type,title,message,link,entity_type,entity_id) VALUES (?,'broadcast_assignment','Тебя назначили комментатором',?,'/#/broadcasts','broadcast',?)").bind(commentatorId,"Тебе назначили эфир «"+title+"». Открой раздел трансляций.",String(id)).run();
      await env.DB.prepare("INSERT INTO audit_events (id,actor_id,action,entity_type,entity_id,before_json,after_json) VALUES (?,?,'broadcast_updated','broadcast',?,?,?)")
        .bind(await createAuditEventId(env.DB),auth.user.id,String(id),JSON.stringify({status:before.status,stream_url:before.stream_url}),JSON.stringify({status,stream_url:streamUrl})).run();
      return json({data:{id,tournament_id:before.tournament_id,title,platform,stream_url:streamUrl,scheduled_at:scheduledAt,status,commentator_user_id:commentatorId}});
    }
    return fail("UNKNOWN_ACTION","Неизвестное действие.");
  }catch(error){
    console.error("MERCY broadcasts write failed:",error);
    return fail("BROADCAST_WRITE_FAILED","Не удалось сохранить эфир.",500);
  }
}
export function onRequestPut(){return methodNotAllowed("GET, POST")}
export function onRequestDelete(){return methodNotAllowed("GET, POST")}
