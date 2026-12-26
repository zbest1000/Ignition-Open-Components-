import { patchPolygons3DOnGeo3D, rawRegionPolygons } from '../core/glPatches';

/**
 * A stand-in for echarts-gl 2.1.0's Polygons3DSeries: getRegionPolygonCoords
 * runs every point through coordinateSystem.dataToPoint, as the original does.
 */
function makeSeriesClass() {
    class Series {
        coordinateSystem: { type: string; dataToPoint: (p: number[]) => number[] };
        private items: Array<{ option: unknown; coords?: unknown; multiPolygon?: boolean }>;

        constructor(type: string, items: Array<{ option: unknown; coords?: unknown; multiPolygon?: boolean }>) {
            // dataToPoint as geo3D does it: a transformed 3D point [x, altitude, z]
            this.coordinateSystem = { type, dataToPoint: p => [p[0] * 10, 5, p[1] * 10] };
            this.items = items;
        }

        getData() {
            return {
                getItemModel: (idx: number) => {
                    const item = this.items[idx];
                    return {
                        option: item.option,
                        get: (key: string) => (key === 'multiPolygon' ? item.multiPolygon : undefined),
                        getShallow: (key: string) => (key === 'coords' ? item.coords : undefined),
                    };
                },
            };
        }

        getRegionPolygonCoords(idx: number) {
            const model = this.getData().getItemModel(idx);
            let coords = (Array.isArray(model.option) ? model.option : model.getShallow('coords')) as number[][][];
            if (!model.get('multiPolygon')) coords = [coords] as unknown as number[][][];
            return (coords as unknown as number[][][][]).map(polygon => ({
                exterior: polygon[0].map(p => this.coordinateSystem.dataToPoint(p)),
                interiors: polygon.slice(1).map(ring => ring.map(p => this.coordinateSystem.dataToPoint(p))),
            }));
        }
    }
    return Series;
}

const SQUARE = [[0, 0], [4, 0], [4, 3], [0, 3]];
const HOLE = [[1, 1], [2, 1], [2, 2]];

describe('patchPolygons3DOnGeo3D', () => {
    it('passes raw coordinates to the builder on geo3D, as geo3D regions do', () => {
        const Series = makeSeriesClass();
        expect(patchPolygons3DOnGeo3D(Series)).toBe(true);
        const series = new Series('geo3D', [{ option: { coords: [SQUARE, HOLE] }, coords: [SQUARE, HOLE] }]);
        expect(series.getRegionPolygonCoords(0)).toEqual([{ exterior: SQUARE, interiors: [HOLE] }]);
    });

    it('accepts a bare coordinate array as the data item', () => {
        const Series = makeSeriesClass();
        patchPolygons3DOnGeo3D(Series);
        const series = new Series('geo3D', [{ option: [SQUARE] }]);
        expect(series.getRegionPolygonCoords(0)).toEqual([{ exterior: SQUARE, interiors: [] }]);
    });

    it('handles multiPolygon items', () => {
        const Series = makeSeriesClass();
        patchPolygons3DOnGeo3D(Series);
        const other = [[10, 10], [12, 10], [12, 12]];
        const series = new Series('geo3D', [{ option: {}, coords: [[SQUARE], [other]], multiPolygon: true }]);
        expect(series.getRegionPolygonCoords(0)).toEqual([
            { exterior: SQUARE, interiors: [] },
            { exterior: other, interiors: [] },
        ]);
    });

    it('keeps the original behaviour on other coordinate systems', () => {
        const Series = makeSeriesClass();
        patchPolygons3DOnGeo3D(Series);
        const series = new Series('globe', [{ option: [SQUARE] }]);
        expect(series.getRegionPolygonCoords(0)[0].exterior[1]).toEqual([40, 5, 0]);
    });

    it('patches a class only once', () => {
        const Series = makeSeriesClass();
        patchPolygons3DOnGeo3D(Series);
        const patched = Series.prototype.getRegionPolygonCoords;
        expect(patchPolygons3DOnGeo3D(Series)).toBe(true);
        expect(Series.prototype.getRegionPolygonCoords).toBe(patched);
    });

    it('does nothing when the class is missing or no longer has the method', () => {
        expect(patchPolygons3DOnGeo3D(undefined)).toBe(false);
        expect(patchPolygons3DOnGeo3D({ prototype: {} })).toBe(false);
    });
});

describe('rawRegionPolygons', () => {
    it('drops malformed rings instead of passing them to the triangulator', () => {
        expect(rawRegionPolygons(null, false)).toEqual([]);
        expect(rawRegionPolygons('x', false)).toEqual([]);
        expect(rawRegionPolygons([[SQUARE, 'bad', HOLE]] as unknown, true)).toEqual([{ exterior: SQUARE, interiors: [HOLE] }]);
        expect(rawRegionPolygons([null, [SQUARE]] as unknown, true)).toEqual([{ exterior: SQUARE, interiors: [] }]);
    });
});
