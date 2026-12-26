// @ts-nocheck
// NOVA Web Push sender — Supabase Edge Function (Deno).
//
// Trigger: Database Webhook on public.notifications (INSERT) pointing here.
// Secrets required (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com),
//   PUSH_WEBHOOK_SECRET
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by Supabase.
//
// Header expected from the webhook:  x-push-secret: <PUSH_WEBHOOK_SECRET>
// (or Authorization: Bearer <PUSH_WEBHOOK_SECRET>).
//
// The payload respects the recipient's `notification_preview` privacy setting:
// when previews are OFF the push only says that a new notification arrived.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const secret = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '';
  const authorization = req.headers.get('authorization') ?? '';
  const supplied =
    req.headers.get('x-push-secret') ?? authorization.replace(/^Bearer\s+/i, '');
  if (!secret || supplied !== secret) return json({ error: 'Unauthorized' }, 401);

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const subject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@nova.app';
  if (!publicKey || !privateKey) return json({ error: 'VAPID keys missing' }, 500);

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  if (payload?.type !== 'INSERT' || payload?.table !== 'notifications' || payload?.schema !== 'public') {
    return json({ skipped: 'not a notifications INSERT' });
  }

  const row = payload.record ?? {};
  const recipientLayerId = row.recipient_layer_id ?? null;
  if (!recipientLayerId) return json({ skipped: 'no recipient_layer_id' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );

  const { data: layer } = await admin
    .from('layers')
    .select('user_id')
    .eq('id', recipientLayerId)
    .maybeSingle();
  if (!layer?.user_id) return json({ skipped: 'recipient layer not found' });

  const { data: privacy } = await admin
    .from('privacy_settings')
    .select('notification_preview')
    .eq('user_id', layer.user_id)
    .maybeSingle();
  const preview = Boolean(privacy?.notification_preview);

  const { data: subscriptions, error } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', layer.user_id)
    .or(`layer_id.eq.${recipientLayerId},layer_id.is.null`);
  if (error) return json({ error: error.message }, 500);
  if (!subscriptions?.length) return json({ skipped: 'no subscriptions' });

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const pushPayload = JSON.stringify({
    title: preview ? row.title ?? 'NOVA' : 'NOVA',
    body: preview
      ? row.body ?? 'Nayi notification aayi hai.'
      : 'Aapke liye nayi notification hai. Kholkar dekho.',
    url: '/sanket',
    tag: row.id ?? 'nova',
  });

  let sent = 0;
  let removed = 0;
  await Promise.all(
    subscriptions.map(async (subscription: any) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          pushPayload,
          { TTL: 3600, urgency: 'normal' },
        );
        sent += 1;
      } catch (err: any) {
        const status = err?.statusCode ?? 0;
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('id', subscription.id);
          removed += 1;
        } else {
          console.error('push send failed', status, err?.message ?? err);
        }
      }
    }),
  );

  return json({ sent, removed });
});
