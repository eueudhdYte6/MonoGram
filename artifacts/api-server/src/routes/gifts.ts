import { randomUUID } from 'node:crypto';
import { Router, type IRouter } from 'express';
import sharp from 'sharp';
import { isAdminPhone, requireDemoSession } from '../lib/demo-session';
import { supabaseAdmin } from '../lib/supabase-admin';

type GiftKind = 'regular' | 'collectible';
type GiftAssetType = 'image' | 'animated' | 'lottie';

const router: IRouter = Router();
const giftFields = 'id, title, price, kind, asset_url, asset_type, created_at, updated_at';
const inventoryFields = 'id, owner_id, gift_id, kind, acquired_at, visible_in_profile, source, received_from';

function apiError(message: string, status = 400) {
  return Object.assign(new Error(message), { status });
}

function checkError(error: { message?: string } | null) {
  if (error) throw apiError(error.message || 'Не удалось выполнить запрос.');
}

function userId(req: Parameters<typeof requireDemoSession>[0]) {
  if (!req.demoIdentity) throw apiError('Сессия завершена. Войдите снова.', 401);
  return req.demoIdentity.id;
}

function requireAdmin(req: Parameters<typeof requireDemoSession>[0]) {
  if (!req.demoIdentity?.phone || !isAdminPhone(req.demoIdentity.phone)) {
    throw apiError('Доступно только администратору.', 403);
  }
}

function validGiftKind(value: unknown): value is GiftKind {
  return value === 'regular' || value === 'collectible';
}

function validAssetType(value: unknown): value is GiftAssetType {
  return value === 'image' || value === 'animated' || value === 'lottie';
}

function giftResponse(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    price: Number(row.price),
    kind: row.kind,
    assetUrl: row.asset_url,
    assetType: row.asset_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function inventoryResponse(row: Record<string, unknown>) {
  const gift = row.gift as Record<string, unknown> | null;
  return {
    id: row.id,
    ownerId: row.owner_id,
    giftId: row.gift_id,
    kind: row.kind,
    acquiredAt: row.acquired_at,
    visibleInProfile: row.visible_in_profile,
    source: row.source,
    receivedFrom: row.received_from,
    gift: gift ? giftResponse(gift) : null,
  };
}

function storagePathFromUrl(url: string) {
  try {
    const marker = '/gift-assets/';
    const index = new URL(url).pathname.indexOf(marker);
    return index >= 0 ? new URL(url).pathname.slice(index + marker.length) : '';
  } catch {
    return '';
  }
}

router.use(requireDemoSession);

router.get('/gifts', async (req, res, next) => {
  try {
    userId(req);
    const { data, error } = await supabaseAdmin
      .from('gifts')
      .select(giftFields)
      .order('created_at', { ascending: false });
    checkError(error);
    res.json((data ?? []).map(row => giftResponse(row as Record<string, unknown>)));
  } catch (error) {
    next(error);
  }
});

router.get('/gifts/inventory', async (req, res, next) => {
  try {
    const id = userId(req);
    const { data, error } = await supabaseAdmin
      .from('gift_inventory')
      .select(`${inventoryFields}, gift:gifts(${giftFields})`)
      .eq('owner_id', id)
      .order('acquired_at', { ascending: false });
    checkError(error);
    res.json((data ?? []).map(row => inventoryResponse(row as Record<string, unknown>)));
  } catch (error) {
    next(error);
  }
});

router.get('/gifts/saved-conversation', async (req, res, next) => {
  try {
    const id = userId(req);
    const { data, error } = await supabaseAdmin.rpc('demo_get_saved_messages_conversation', {
      p_user_id: id,
    });
    checkError(error);
    if (typeof data !== 'string') throw apiError('Не удалось открыть «Избранное».');
    res.json({ conversationId: data });
  } catch (error) {
    next(error);
  }
});

router.post('/gifts/:id/purchase', async (req, res, next) => {
  try {
    const id = userId(req);
    const { data, error } = await supabaseAdmin.rpc('demo_purchase_gift', {
      p_user_id: id,
      p_gift_id: req.params.id,
    });
    checkError(error);
    if (typeof data !== 'number') throw apiError('Подарок не куплен.');
    res.json({ balance: data });
  } catch (error) {
    next(error);
  }
});

router.post('/gifts/:id/send', async (req, res, next) => {
  try {
    const id = userId(req);
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : '';
    if (!targetId) throw apiError('Выберите получателя.');
    const { data, error } = await supabaseAdmin.rpc('demo_send_gift', {
      p_user_id: id,
      p_gift_id: req.params.id,
      p_target_id: targetId,
    });
    checkError(error);
    if (typeof data !== 'string') throw apiError('Подарок не отправлен.');
    res.json({ conversationId: data });
  } catch (error) {
    next(error);
  }
});

router.patch('/gifts/inventory/:id/visibility', async (req, res, next) => {
  try {
    const id = userId(req);
    const visible = req.body?.visible;
    if (typeof visible !== 'boolean') throw apiError('Некорректный статус подарка.');
    const { data, error } = await supabaseAdmin
      .from('gift_inventory')
      .update({ visible_in_profile: visible })
      .eq('id', req.params.id)
      .eq('owner_id', id)
      .select(inventoryFields)
      .maybeSingle();
    checkError(error);
    if (!data) throw apiError('Подарок не найден.', 404);
    res.json({ ok: true, visibleInProfile: visible });
  } catch (error) {
    next(error);
  }
});

router.post('/admin/gifts/upload', async (req, res, next) => {
  try {
    requireAdmin(req);
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const filename = typeof req.body?.filename === 'string' ? req.body.filename : 'gift';
    const match = /^data:(image\/(?:jpeg|png|webp|gif)|application\/json|text\/json);base64,(.+)$/s.exec(dataUrl);
    if (!match) throw apiError('Выберите JPG, PNG, WebP, GIF или JSON/Lottie.');
    const mime = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length) throw apiError('Файл пуст.');

    let output = buffer;
    let contentType = mime;
    let assetType: GiftAssetType;
    let extension: string;
    if (mime === 'application/json' || mime === 'text/json') {
      if (buffer.length > 5 * 1024 * 1024) throw apiError('JSON/Lottie должен быть не больше 5 МБ.');
      try {
        output = Buffer.from(JSON.stringify(JSON.parse(buffer.toString('utf8'))));
      } catch {
        throw apiError('Некорректный JSON/Lottie.');
      }
      contentType = 'application/json';
      assetType = 'lottie';
      extension = 'json';
    } else {
      try {
        output = await sharp(buffer, { animated: mime === 'image/gif' })
          .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82, loop: mime === 'image/gif' ? 2 : 0 })
          .toBuffer();
      } catch {
        throw apiError('Не удалось обработать изображение.');
      }
      contentType = 'image/webp';
      assetType = mime === 'image/gif' ? 'animated' : 'image';
      extension = 'webp';
    }

    const storagePath = `${randomUUID()}-${filename.replace(/[^a-z0-9_.-]/gi, '-').slice(-80)}.${extension}`;
    const { error } = await supabaseAdmin.storage
      .from('gift-assets')
      .upload(storagePath, output, { contentType, upsert: false });
    checkError(error);
    const { data } = supabaseAdmin.storage.from('gift-assets').getPublicUrl(storagePath);
    res.json({ assetUrl: data.publicUrl, assetType });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/gifts', async (req, res, next) => {
  try {
    requireAdmin(req);
    const { data, error } = await supabaseAdmin
      .from('gifts')
      .select(giftFields)
      .order('created_at', { ascending: false });
    checkError(error);
    res.json((data ?? []).map(row => giftResponse(row as Record<string, unknown>)));
  } catch (error) {
    next(error);
  }
});

router.post('/admin/gifts', async (req, res, next) => {
  try {
    requireAdmin(req);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const price = Number(req.body?.price);
    const kind = req.body?.kind;
    const assetUrl = typeof req.body?.assetUrl === 'string' ? req.body.assetUrl.trim() : '';
    const assetType = req.body?.assetType;
    if (title.length < 2 || title.length > 80) throw apiError('Название подарка должно содержать от 2 до 80 символов.');
    if (!Number.isInteger(price) || price < 1 || price > 1000000) throw apiError('Введите корректную цену.');
    if (!validGiftKind(kind) || !validAssetType(assetType) || !assetUrl) throw apiError('Введите тип и файл подарка.');
    const { data, error } = await supabaseAdmin
      .from('gifts')
      .insert({ title, price, kind, asset_url: assetUrl, asset_type: assetType })
      .select(giftFields)
      .single();
    checkError(error);
    res.status(201).json(giftResponse(data as Record<string, unknown>));
  } catch (error) {
    next(error);
  }
});

router.patch('/admin/gifts/:id', async (req, res, next) => {
  try {
    requireAdmin(req);
    const update: Record<string, unknown> = {};
    if (typeof req.body?.title === 'string') {
      const title = req.body.title.trim();
      if (title.length < 2 || title.length > 80) throw apiError('Название подарка должно содержать от 2 до 80 символов.');
      update.title = title;
    }
    if (req.body?.price !== undefined) {
      const price = Number(req.body.price);
      if (!Number.isInteger(price) || price < 1 || price > 1000000) throw apiError('Введите корректную цену.');
      update.price = price;
    }
    if (req.body?.kind !== undefined) {
      if (!validGiftKind(req.body.kind)) throw apiError('Некорректный тип подарка.');
      update.kind = req.body.kind;
    }
    if (req.body?.assetUrl !== undefined) {
      if (typeof req.body.assetUrl !== 'string' || !req.body.assetUrl.trim()) throw apiError('Некорректный файл подарка.');
      update.asset_url = req.body.assetUrl.trim();
    }
    if (req.body?.assetType !== undefined) {
      if (!validAssetType(req.body.assetType)) throw apiError('Некорректный тип файла.');
      update.asset_type = req.body.assetType;
    }
    if (!Object.keys(update).length) throw apiError('Нет изменений.');
    update.updated_at = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from('gifts')
      .update(update)
      .eq('id', req.params.id)
      .select(giftFields)
      .maybeSingle();
    checkError(error);
    if (!data) throw apiError('Подарок не найден.', 404);
    res.json(giftResponse(data as Record<string, unknown>));
  } catch (error) {
    next(error);
  }
});

router.delete('/admin/gifts/:id', async (req, res, next) => {
  try {
    requireAdmin(req);
    const { data: gift, error: giftError } = await supabaseAdmin
      .from('gifts')
      .select('asset_url')
      .eq('id', req.params.id)
      .maybeSingle();
    checkError(giftError);
    if (!gift) throw apiError('Подарок не найден.', 404);
    const { error } = await supabaseAdmin.from('gifts').delete().eq('id', req.params.id);
    checkError(error);
    const path = storagePathFromUrl(String(gift.asset_url));
    if (path) {
      const { error: storageError } = await supabaseAdmin.storage.from('gift-assets').remove([path]);
      if (storageError) checkError(storageError);
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
