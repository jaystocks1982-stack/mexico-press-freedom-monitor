import { NextRequest, NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

import { isAdminSession } from "@/lib/supabase/server";

/**
 * POST /api/admin/upload-blog-image
 *
 * Authenticated multipart upload of one image (PNG/JPG/WebP/GIF, max 5 MB)
 * to the PUBLIC Supabase Storage bucket `blog-images`. Optional form field
 * `folder` = "posts" (default, blog editor) or "articles" (admin article
 * thumbnails). Returns { url } — the public URL to embed/save.
 *
 * Setup (Supabase Dashboard): create a PUBLIC bucket named `blog-images`
 * with a policy allowing the service role to insert, e.g.:
 *   create policy "blog images upload" on storage.objects for insert
 *   to service_role with check (bucket_id = 'blog-images');
 * Public read is granted by the bucket being public.
 */

export const dynamic = "force-dynamic";

export const maxDuration = 60;

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const EXT_BY_TYPE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "expected multipart/form-data" }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing 'file' field" }, { status: 400 });
  }
  const ext = EXT_BY_TYPE[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: `unsupported file type "${file.type}" — use PNG, JPG, WebP or GIF` },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "file too large — max 5 MB" }, { status: 413 });
  }

  // Optional subfolder inside the same public bucket: "posts" (blog editor)
  // or "articles" (manual article thumbnails in /admin).
  const folderRaw = String(formData.get("folder") ?? "posts").trim();
  const folder = folderRaw === "articles" ? "articles" : "posts";

  const supabase = createAdminClient();
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from("blog-images")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) {
    return NextResponse.json(
      {
        error: `storage upload failed: ${upErr.message}` +
          ( /bucket/i.test(upErr.message)
            ? " — create a PUBLIC bucket named 'blog-images' in the Supabase Dashboard (Storage)"
            : "" ),
      },
      { status: 500 }
    );
  }
  const { data } = supabase.storage.from("blog-images").getPublicUrl(path);
  if (!data?.publicUrl) {
    return NextResponse.json({ error: "could not build public URL" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, url: data.publicUrl });
}
