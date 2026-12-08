import { Prisma } from '../prismaClient';

type SubitemDb = Pick<
    Prisma.TransactionClient,
    | 'studnie_order_positions'
    | 'studnie_order_position_configs'
    | 'studnie_order_position_transitions'
>;

const CONFIG_FIELDS = [
    'productId',
    'quantity',
    'frozenPrice',
    'frozenPriceBase',
    'frozenStandalonePrice',
    'frozenName',
    'disablePehd',
    'disablePreco',
    'isPsiaBuda',
    'autoAdded',
    'height',
    '_addedAt',
    '_elemId'
] as const;

const TRANSITION_FIELDS = [
    'productId',
    'dn',
    'rzednaWlaczenia',
    'angle',
    'angleExecution',
    'angleGony',
    'flowType',
    'doplata',
    'frozenPrice',
    'frozenPriceBase',
    'frozenName',
    'frozenDrillingPrice',
    'frozenDrillingName',
    'frozenDrillingDn',
    'frozenTransitionPrice',
    'katWlaczenia',
    'isCustom',
    'customName',
    'customPrice',
    'customWeight',
    'customTypeId',
    'zapasDol',
    'zapasGora',
    'zapasDolMin',
    'zapasGoraMin',
    'id',
    'displayIndex',
    'tempCategory',
    'spadekKineta',
    'spadekMufa'
] as const;

type JsonRecord = Record<string, unknown>;
type StoredConfig = Prisma.studnie_order_position_configsGetPayload<object>;
type StoredTransition = Prisma.studnie_order_position_transitionsGetPayload<object>;
type StoredPosition = Prisma.studnie_order_positionsGetPayload<{
    include: { configItems: true; transitions: true };
}>;

export class OrderPositionSubitemError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'OrderPositionSubitemError';
    }
}

function isRecord(value: unknown): value is JsonRecord {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function requireRecord(value: unknown, label: string): JsonRecord {
    if (!isRecord(value)) {
        throw new OrderPositionSubitemError(`${label} ma nieprawidłową strukturę`);
    }
    return value;
}

function rejectUnknownFields(value: JsonRecord, fields: readonly string[], label: string): void {
    const allowed = new Set(fields);
    const unknown = Object.keys(value).filter((key) => !allowed.has(key));
    if (unknown.length > 0) {
        throw new OrderPositionSubitemError(
            `${label} zawiera nieznane pole: ${unknown.slice(0, 5).join(', ')}`
        );
    }
}

function presentFields(value: JsonRecord, fields: readonly string[]): string[] {
    return fields.filter(
        (field) => Object.prototype.hasOwnProperty.call(value, field) && value[field] !== undefined
    );
}

function decimalValue(value: unknown, field: string): Prisma.Decimal | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new OrderPositionSubitemError(`${field} musi być skończoną liczbą`);
    }
    return new Prisma.Decimal(value);
}

function moneyValue(value: unknown, field: string): Prisma.Decimal | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new OrderPositionSubitemError(`${field} musi być skończoną kwotą`);
    }
    return new Prisma.Decimal(value);
}

function booleanValue(value: unknown, field: string): boolean | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'boolean') {
        throw new OrderPositionSubitemError(`${field} musi mieć wartość logiczną`);
    }
    return value;
}

function stringValue(value: unknown, field: string): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
        throw new OrderPositionSubitemError(`${field} musi być tekstem`);
    }
    return value;
}

function integerValue(value: unknown, field: string): number | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
        throw new OrderPositionSubitemError(`${field} musi być bezpieczną liczbą całkowitą`);
    }
    return value;
}

function bigintValue(value: unknown, field: string): bigint | null {
    const number = integerValue(value, field);
    return number === null ? null : BigInt(number);
}

function mixedValue(
    value: unknown,
    field: string
): {
    number: Prisma.Decimal | null;
    text: string | null;
    type: 'number' | 'string' | null;
} {
    if (value === undefined || value === null) return { number: null, text: null, type: null };
    if (typeof value === 'number' && Number.isFinite(value)) {
        return { number: new Prisma.Decimal(value), text: null, type: 'number' };
    }
    if (typeof value === 'string') return { number: null, text: value, type: 'string' };
    throw new OrderPositionSubitemError(`${field} musi być liczbą, tekstem albo NULL`);
}

function mixedTextValue(
    value: unknown,
    field: string
): {
    text: string | null;
    type: 'number' | 'string' | null;
} {
    if (value === undefined || value === null) return { text: null, type: null };
    if (typeof value === 'number' && Number.isFinite(value)) {
        return { text: String(value), type: 'number' };
    }
    if (typeof value === 'string') return { text: value, type: 'string' };
    throw new OrderPositionSubitemError(`${field} musi być liczbą, tekstem albo NULL`);
}

function optionalArrayState(value: unknown, field: string): 'missing' | 'null' | 'array' {
    if (value === undefined) return 'missing';
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    throw new OrderPositionSubitemError(`${field} musi być tablicą albo NULL`);
}

function asArray(value: unknown, field: string): unknown[] {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) throw new OrderPositionSubitemError(`${field} musi być tablicą`);
    return value;
}

function configCreateInput(
    idPzk: bigint,
    raw: unknown,
    ordinal: number
): Prisma.studnie_order_position_configsCreateManyInput {
    const value = requireRecord(raw, `config[${ordinal}]`);
    rejectUnknownFields(value, CONFIG_FIELDS, `config[${ordinal}]`);
    const elementId = value._elemId;
    const addedAt = value._addedAt;
    return {
        idPzk,
        ordinal,
        productId: stringValue(value.productId, `config[${ordinal}].productId`),
        quantity: decimalValue(value.quantity, `config[${ordinal}].quantity`),
        frozenPrice: moneyValue(value.frozenPrice, `config[${ordinal}].frozenPrice`),
        frozenPriceBase: moneyValue(value.frozenPriceBase, `config[${ordinal}].frozenPriceBase`),
        frozenStandalonePrice: moneyValue(
            value.frozenStandalonePrice,
            `config[${ordinal}].frozenStandalonePrice`
        ),
        frozenName: stringValue(value.frozenName, `config[${ordinal}].frozenName`),
        disablePehd: booleanValue(value.disablePehd, `config[${ordinal}].disablePehd`),
        disablePreco: booleanValue(value.disablePreco, `config[${ordinal}].disablePreco`),
        isPsiaBuda: booleanValue(value.isPsiaBuda, `config[${ordinal}].isPsiaBuda`),
        autoAdded: booleanValue(value.autoAdded, `config[${ordinal}].autoAdded`),
        height: decimalValue(value.height, `config[${ordinal}].height`),
        addedAt: bigintValue(addedAt, `config[${ordinal}]._addedAt`),
        elementId: stringValue(elementId, `config[${ordinal}]._elemId`),
        fieldPresence: presentFields(value, CONFIG_FIELDS)
    };
}

function transitionCreateInput(
    idPzk: bigint,
    raw: unknown,
    ordinal: number
): Prisma.studnie_order_position_transitionsCreateManyInput {
    const value = requireRecord(raw, `przejscia[${ordinal}]`);
    rejectUnknownFields(value, TRANSITION_FIELDS, `przejscia[${ordinal}]`);
    const dn = mixedTextValue(value.dn, `przejscia[${ordinal}].dn`);
    const rzedna = mixedValue(value.rzednaWlaczenia, `przejscia[${ordinal}].rzednaWlaczenia`);
    const angleGony = mixedValue(value.angleGony, `przejscia[${ordinal}].angleGony`);
    const drillingDn = mixedValue(value.frozenDrillingDn, `przejscia[${ordinal}].frozenDrillingDn`);
    const katWlaczenia = mixedTextValue(value.katWlaczenia, `przejscia[${ordinal}].katWlaczenia`);
    return {
        idPzk,
        ordinal,
        productId: stringValue(value.productId, `przejscia[${ordinal}].productId`),
        dnText: dn.text,
        dnType: dn.type,
        rzednaWlaczenia: rzedna.number,
        rzednaWlaczeniaText: rzedna.text,
        rzednaWlaczeniaType: rzedna.type,
        angle: decimalValue(value.angle, `przejscia[${ordinal}].angle`),
        angleExecution: decimalValue(value.angleExecution, `przejscia[${ordinal}].angleExecution`),
        angleGony: angleGony.number,
        angleGonyText: angleGony.text,
        angleGonyType: angleGony.type,
        flowType: stringValue(value.flowType, `przejscia[${ordinal}].flowType`),
        doplata: moneyValue(value.doplata, `przejscia[${ordinal}].doplata`),
        frozenPrice: moneyValue(value.frozenPrice, `przejscia[${ordinal}].frozenPrice`),
        frozenPriceBase: moneyValue(value.frozenPriceBase, `przejscia[${ordinal}].frozenPriceBase`),
        frozenName: stringValue(value.frozenName, `przejscia[${ordinal}].frozenName`),
        frozenDrillingPrice: moneyValue(
            value.frozenDrillingPrice,
            `przejscia[${ordinal}].frozenDrillingPrice`
        ),
        frozenDrillingName: stringValue(
            value.frozenDrillingName,
            `przejscia[${ordinal}].frozenDrillingName`
        ),
        frozenDrillingDn: drillingDn.number,
        frozenDrillingDnText: drillingDn.text,
        frozenDrillingDnType: drillingDn.type,
        frozenTransitionPrice: moneyValue(
            value.frozenTransitionPrice,
            `przejscia[${ordinal}].frozenTransitionPrice`
        ),
        katWlaczeniaText: katWlaczenia.text,
        katWlaczeniaType: katWlaczenia.type,
        isCustom: booleanValue(value.isCustom, `przejscia[${ordinal}].isCustom`),
        customName: stringValue(value.customName, `przejscia[${ordinal}].customName`),
        customPrice: moneyValue(value.customPrice, `przejscia[${ordinal}].customPrice`),
        customWeight: decimalValue(value.customWeight, `przejscia[${ordinal}].customWeight`),
        customTypeId: stringValue(value.customTypeId, `przejscia[${ordinal}].customTypeId`),
        zapasDol: decimalValue(value.zapasDol, `przejscia[${ordinal}].zapasDol`),
        zapasGora: decimalValue(value.zapasGora, `przejscia[${ordinal}].zapasGora`),
        zapasDolMin: decimalValue(value.zapasDolMin, `przejscia[${ordinal}].zapasDolMin`),
        zapasGoraMin: decimalValue(value.zapasGoraMin, `przejscia[${ordinal}].zapasGoraMin`),
        transitionId: stringValue(value.id, `przejscia[${ordinal}].id`),
        displayIndex: integerValue(value.displayIndex, `przejscia[${ordinal}].displayIndex`),
        tempCategory: stringValue(value.tempCategory, `przejscia[${ordinal}].tempCategory`),
        spadekKineta: decimalValue(value.spadekKineta, `przejscia[${ordinal}].spadekKineta`),
        spadekMufa: decimalValue(value.spadekMufa, `przejscia[${ordinal}].spadekMufa`),
        fieldPresence: presentFields(value, TRANSITION_FIELDS)
    };
}

export async function saveStudniePositionSubitems(
    tx: SubitemDb,
    idPzk: bigint,
    well: JsonRecord
): Promise<void> {
    const configState = optionalArrayState(well.config, 'config');
    const transitionsState = optionalArrayState(well.przejscia, 'przejscia');
    await tx.studnie_order_positions.update({
        where: { idPzk },
        data: { configState, transitionsState }
    });
    await tx.studnie_order_position_configs.deleteMany({ where: { idPzk } });
    await tx.studnie_order_position_transitions.deleteMany({ where: { idPzk } });
    const configs = asArray(well.config, 'config').map((item, index) =>
        configCreateInput(idPzk, item, index)
    );
    const transitions = asArray(well.przejscia, 'przejscia').map((item, index) =>
        transitionCreateInput(idPzk, item, index)
    );
    if (configs.length > 0) await tx.studnie_order_position_configs.createMany({ data: configs });
    if (transitions.length > 0) {
        await tx.studnie_order_position_transitions.createMany({ data: transitions });
    }
}

function decimalNumber(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    const number = value instanceof Prisma.Decimal ? value.toNumber() : Number(value);
    if (!Number.isFinite(number))
        throw new OrderPositionSubitemError('Nieprawidłowa liczba w podpozycji');
    return number;
}

function outputPresentFields(
    target: JsonRecord,
    source: JsonRecord,
    fields: readonly string[],
    presence: readonly string[]
): void {
    for (const field of fields) {
        if (!presence.includes(field)) continue;
        target[field] = source[field] ?? null;
    }
}

function configToApi(row: StoredConfig): JsonRecord {
    const columns: JsonRecord = {
        productId: row.productId,
        quantity: decimalNumber(row.quantity),
        frozenPrice: decimalNumber(row.frozenPrice),
        frozenPriceBase: decimalNumber(row.frozenPriceBase),
        frozenStandalonePrice: decimalNumber(row.frozenStandalonePrice),
        frozenName: row.frozenName,
        disablePehd: row.disablePehd,
        disablePreco: row.disablePreco,
        isPsiaBuda: row.isPsiaBuda,
        autoAdded: row.autoAdded,
        height: decimalNumber(row.height),
        _addedAt: row.addedAt === null ? null : Number(row.addedAt),
        _elemId: row.elementId
    };
    const result: JsonRecord = {};
    outputPresentFields(result, columns, CONFIG_FIELDS, row.fieldPresence);
    return result;
}

function mixedOutput(type: string | null, numberValue: unknown, textValue: string | null): unknown {
    if (type === 'string') return textValue;
    if (type === 'number') return decimalNumber(numberValue) ?? Number(textValue);
    return null;
}

function mixedTextOutput(type: string | null, textValue: string | null): unknown {
    if (type === 'string') return textValue;
    if (type === 'number' && textValue !== null) return Number(textValue);
    return null;
}

function transitionToApi(row: StoredTransition): JsonRecord {
    const columns: JsonRecord = {
        productId: row.productId,
        dn: mixedTextOutput(row.dnType, row.dnText),
        rzednaWlaczenia: mixedOutput(
            row.rzednaWlaczeniaType,
            row.rzednaWlaczenia,
            row.rzednaWlaczeniaText
        ),
        angle: decimalNumber(row.angle),
        angleExecution: decimalNumber(row.angleExecution),
        angleGony: mixedOutput(row.angleGonyType, row.angleGony, row.angleGonyText),
        flowType: row.flowType,
        doplata: decimalNumber(row.doplata),
        frozenPrice: decimalNumber(row.frozenPrice),
        frozenPriceBase: decimalNumber(row.frozenPriceBase),
        frozenName: row.frozenName,
        frozenDrillingPrice: decimalNumber(row.frozenDrillingPrice),
        frozenDrillingName: row.frozenDrillingName,
        frozenDrillingDn: mixedOutput(
            row.frozenDrillingDnType,
            row.frozenDrillingDn,
            row.frozenDrillingDnText
        ),
        frozenTransitionPrice: decimalNumber(row.frozenTransitionPrice),
        katWlaczenia: mixedTextOutput(row.katWlaczeniaType, row.katWlaczeniaText),
        isCustom: row.isCustom,
        customName: row.customName,
        customPrice: decimalNumber(row.customPrice),
        customWeight: decimalNumber(row.customWeight),
        customTypeId: row.customTypeId,
        zapasDol: decimalNumber(row.zapasDol),
        zapasGora: decimalNumber(row.zapasGora),
        zapasDolMin: decimalNumber(row.zapasDolMin),
        zapasGoraMin: decimalNumber(row.zapasGoraMin),
        id: row.transitionId,
        displayIndex: row.displayIndex,
        tempCategory: row.tempCategory,
        spadekKineta: decimalNumber(row.spadekKineta),
        spadekMufa: decimalNumber(row.spadekMufa)
    };
    const result: JsonRecord = {};
    outputPresentFields(result, columns, TRANSITION_FIELDS, row.fieldPresence);
    return result;
}

export function attachStudniePositionSubitems(
    well: JsonRecord,
    position: StoredPosition
): JsonRecord {
    const result = { ...well };
    if (position.configState === 'null') result.config = null;
    if (position.configState === 'array') {
        result.config = position.configItems.map(configToApi);
    }
    if (position.transitionsState === 'null') result.przejscia = null;
    if (position.transitionsState === 'array') {
        result.przejscia = position.transitions.map(transitionToApi);
    }
    return result;
}

export function stripRelationalStudnieFields(data: JsonRecord): JsonRecord {
    const lubricant = data.lubricant;
    const safeLubricant =
        lubricant && typeof lubricant === 'object' && !Array.isArray(lubricant)
            ? Object.fromEntries(
                  Object.entries(lubricant as JsonRecord).filter(([key]) => key !== 'ID_PZK')
              )
            : lubricant;
    return {
        ...data,
        ...(Array.isArray(data.wells)
            ? {
                  wells: data.wells.map((raw) => {
                      const well = requireRecord(raw, 'well');
                      const {
                          ID_PZK: _idPzk,
                          config: _config,
                          przejscia: _transitions,
                          ...rest
                      } = well;
                      return rest;
                  })
              }
            : {}),
        ...(safeLubricant !== undefined ? { lubricant: safeLubricant } : {})
    };
}

export async function loadStudnieSubitems(
    db: Pick<Prisma.TransactionClient, 'studnie_order_positions'>,
    ids: bigint[]
): Promise<Map<bigint, StoredPosition>> {
    if (ids.length === 0) return new Map();
    const positions = await db.studnie_order_positions.findMany({
        where: { idPzk: { in: ids } },
        include: {
            configItems: { orderBy: { ordinal: 'asc' } },
            transitions: { orderBy: { ordinal: 'asc' } }
        }
    });
    return new Map(positions.map((position) => [position.idPzk, position]));
}
