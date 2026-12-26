import { patchPolygons3DOnGeo3D } from './glPatches';

let pending: Promise<void> | null = null;

/**
 * Loads echarts-gl (3D and WebGL series) on first use and registers it with
 * ECharts. It is a separate chunk so sessions without a GL chart never
 * download it. Charts must be created after this resolves: an ECharts
 * instance only knows the series types registered before it was created.
 *
 * Fixes for echarts-gl bugs (see glPatches.ts) are applied here, once, before
 * any chart uses the classes they patch.
 */
export function loadGL(): Promise<void> {
    if (!pending) {
        const load = Promise.all([
            import(/* webpackChunkName: "echarts-gl" */ 'echarts-gl'),
            import(/* webpackChunkName: "echarts-gl" */ 'echarts-gl/lib/chart/polygons3D/Polygons3DSeries'),
        ]).then(([, polygons3D]) => {
            patchPolygons3DOnGeo3D(polygons3D.default);
        });
        pending = load;
        // A failed download must not be remembered, or the chart could never recover.
        load.catch(() => { if (pending === load) pending = null; });
    }
    return pending;
}
