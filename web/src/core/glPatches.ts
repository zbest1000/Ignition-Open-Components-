/**
 * Fixes applied to echarts-gl after it loads. Each patch names the echarts-gl
 * version it was written against and is skipped if the code it replaces is not
 * there, so an upgrade that changes the class cannot be broken by it.
 */

/** A point as GeoJSON gives it: [x, y] (longitude, latitude, or plan units). */
type Point = number[];
/** One polygon of a region: an outer ring and optional holes. */
interface RegionPolygon { exterior: Point[]; interiors: Point[][] }

interface Polygons3DSeriesLike {
    coordinateSystem?: { type?: string };
    getData(): { getItemModel(idx: number): ItemModelLike };
}
interface ItemModelLike {
    option: unknown;
    get(path: string): unknown;
    getShallow(path: string): unknown;
}
interface Polygons3DSeriesClass {
    prototype: {
        getRegionPolygonCoords?: (this: Polygons3DSeriesLike, idx: number) => RegionPolygon[];
        __openEChartsPatched?: boolean;
    };
}

/**
 * The rings of one polygons3D data item, untransformed: the shape the geo3D
 * component's own regions have (`exterior` / `interiors` of raw [x, y]
 * points). `coords` is the item itself when it is an array, else its `coords`;
 * with `multiPolygon` it is a list of polygons, otherwise one polygon. Rings
 * that are not arrays are dropped rather than passed on to the triangulator.
 */
export function rawRegionPolygons(coords: unknown, multiPolygon: boolean): RegionPolygon[] {
    if (!Array.isArray(coords)) return [];
    const polygons: unknown[] = multiPolygon ? coords : [coords];
    const out: RegionPolygon[] = [];
    for (const polygon of polygons) {
        if (!Array.isArray(polygon) || !Array.isArray(polygon[0])) continue;
        const [exterior, ...interiors] = polygon as Point[][];
        out.push({ exterior, interiors: interiors.filter(Array.isArray) });
    }
    return out;
}

/**
 * echarts-gl 2.1.0: polygons3D on a geo3D coordinate system draws every
 * polygon collapsed onto one line along the front edge of the map.
 *
 * Polygons3DSeries.getRegionPolygonCoords converts each point with
 * geo3D.dataToPoint(), which already applies the geo3D transform and returns
 * a 3D point [x, altitude, z]. Geo3DBuilder, which draws the polygons, then
 * reads that point as a 2D map coordinate [x, y] and applies the same
 * transform again. The geo3D component's own regions do not go through
 * dataToPoint: they hand the builder raw coordinates. On geo3D this patch
 * does the same for polygons3D. Other coordinate systems (globe, mapbox3D,
 * maptalks3D) keep the original code.
 *
 * Returns true if the class was patched (now or before).
 */
export function patchPolygons3DOnGeo3D(SeriesClass: Polygons3DSeriesClass | undefined): boolean {
    const proto = SeriesClass?.prototype;
    const original = proto?.getRegionPolygonCoords;
    if (!proto || typeof original !== 'function') return false;
    if (proto.__openEChartsPatched) return true;

    proto.getRegionPolygonCoords = function (this: Polygons3DSeriesLike, idx: number): RegionPolygon[] {
        if (this.coordinateSystem?.type !== 'geo3D') return original.call(this, idx);
        const itemModel = this.getData().getItemModel(idx);
        const coords = Array.isArray(itemModel.option) ? itemModel.option : itemModel.getShallow('coords');
        return rawRegionPolygons(coords, Boolean(itemModel.get('multiPolygon')));
    };
    proto.__openEChartsPatched = true;
    return true;
}
