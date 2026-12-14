import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export async function GET(
  request: NextRequest,
  context: { params: { bucket: string; path: string[] } }
) {
  const bucket = context.params.bucket;
  const filePath = context.params.path.join('/');

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(filePath, 3600);

  if (error || !data?.signedUrl) {
    console.error(`Error generating signed URL for ${bucket}/${filePath}:`, error);
    return new NextResponse(JSON.stringify({ error, bucket, filePath }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }

  return NextResponse.redirect(data.signedUrl);
}
