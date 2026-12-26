declare module 'echarts-gl' {
    const echartsGL: void;
    export default echartsGL;
}

/** Imported only to patch the class; see core/glPatches.ts. */
declare module 'echarts-gl/lib/chart/polygons3D/Polygons3DSeries' {
    const Polygons3DSeries: { prototype: Record<string, unknown> };
    export default Polygons3DSeries;
}
