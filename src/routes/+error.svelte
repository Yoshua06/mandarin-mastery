<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>{page.status} · HanziPath</title>
</svelte:head>

<div class="card" style="max-width:560px;margin:48px auto;text-align:center;padding:36px 28px;">
	<div class="seal-badge" style="margin:0 auto 14px;">汉</div>
	<div class="badge badge-vermilion" style="margin-bottom:10px;">HTTP {page.status}</div>
	<h1 style="margin:0 0 8px;font-size:22px;">
		{page.status === 404 ? 'Page Not Found' : 'Something Went Wrong'}
	</h1>
	<p class="card-desc" style="margin-bottom:20px;">
		{page.error?.message || 'The studio page you requested could not be loaded.'}
	</p>
	<a href="/" class="btn btn-primary" style="text-decoration:none;">Return to Today's Studio</a>
</div>
