// Types for typed-annotations.mjs: the typed JSON tree and the annotation values of annotation_types.bend.
import type { List } from './lists.mjs';
export { list, array } from './lists.mjs';
export type { List, Maybe } from './lists.mjs';

// ── JSON, as a tree that keeps every number's own spelling ─────────────────
export interface JsonNumber { readonly $: 'JsonNumber'; readonly literal: string }
export interface JsonPair { readonly $: 'JsonPair'; readonly key: string; readonly value: Json }
export interface JNull { readonly $: 'JNull' }
export interface JBool { readonly $: 'JBool'; readonly value: boolean }
export interface JNumber { readonly $: 'JNumber'; readonly value: JsonNumber }
export interface JString { readonly $: 'JString'; readonly value: string }
export interface JArray { readonly $: 'JArray'; readonly items: List<Json> }
export interface JObject { readonly $: 'JObject'; readonly members: List<JsonPair> }
export type Json = JNull | JBool | JNumber | JString | JArray | JObject;
/** What JSON.parse returns. */
export type NativeJson = null | boolean | number | string | NativeJson[] | { [key: string]: NativeJson };

// ── The annotation, as annotation_types.bend has it ────────────────────────
export interface Member { readonly $: 'Member'; readonly key: string; readonly value: Json }
export type Field<A> = { readonly $: 'AbsentField' } | { readonly $: 'PresentField'; readonly value: A };
export type Nullable<A> = { readonly $: 'NullField' } | { readonly $: 'NonNullField'; readonly value: A };
export interface Utf16Offset { readonly $: 'Utf16Offset'; readonly number: JsonNumber }
export type Selector =
    | { readonly $: 'QuoteSelector'; readonly exact: string; readonly prefix: Field<string>; readonly suffix: Field<string>; readonly extensions: List<Member> }
    | { readonly $: 'PositionSelector'; readonly start: Utf16Offset; readonly end: Utf16Offset; readonly extensions: List<Member> }
    | { readonly $: 'DomRangeSelector'; readonly startContainer: string; readonly startOffset: Utf16Offset; readonly endContainer: string; readonly endOffset: Utf16Offset; readonly extensions: List<Member> }
    | { readonly $: 'ExtensionSelector'; readonly kind: string; readonly members: List<Member> };
export interface Target { readonly $: 'Target'; readonly source: string; readonly selectors: Field<List<Selector>>; readonly extensions: List<Member> }
export type Title = { readonly $: 'TitleText'; readonly value: string } | { readonly $: 'TitleList'; readonly values: List<string> };
export interface DocumentLink { readonly $: 'DocumentLink'; readonly href: string; readonly rel: Field<string>; readonly mediaType: Field<string>; readonly extensions: List<Member> }
export interface MetadataEntry { readonly $: 'MetadataEntry'; readonly key: string; readonly values: List<string> }
export interface WebMetadata {
    readonly $: 'WebMetadata';
    readonly dc: Field<List<MetadataEntry>>; readonly eprints: Field<List<MetadataEntry>>; readonly facebook: Field<List<MetadataEntry>>;
    readonly highwire: Field<List<MetadataEntry>>; readonly prism: Field<List<MetadataEntry>>; readonly twitter: Field<List<MetadataEntry>>;
}
export interface DocumentMetadata {
    readonly $: 'DocumentMetadata';
    readonly title: Field<Title>; readonly links: Field<List<DocumentLink>>; readonly fingerprint: Field<string>; readonly favicon: Field<string>;
    readonly web: WebMetadata; readonly extensions: List<Member>;
}
export interface Permissions { readonly $: 'Permissions'; readonly read: Field<List<string>>; readonly update: Field<List<string>>; readonly delete: Field<List<string>>; readonly extensions: List<Member> }
export interface UserInfo { readonly $: 'UserInfo'; readonly displayName: Field<Nullable<string>>; readonly extensions: List<Member> }
export interface Links { readonly $: 'Links'; readonly html: Field<string>; readonly incontext: Field<string>; readonly json: Field<string>; readonly extensions: List<Member> }
export interface Moderation { readonly $: 'Moderation'; readonly flagCount: Field<JsonNumber>; readonly extensions: List<Member> }
export interface Identity { readonly $: 'Identity'; readonly id: Field<string>; readonly group: Field<string>; readonly user: Field<string>; readonly permissions: Field<Permissions>; readonly userInfo: Field<Nullable<UserInfo>> }
export interface Content { readonly $: 'Content'; readonly text: Field<string>; readonly tags: Field<List<string>>; readonly targets: Field<List<Target>>; readonly references: Field<List<string>> }
export interface Audit { readonly $: 'Audit'; readonly created: Field<string>; readonly updated: Field<string>; readonly uri: Field<string> }
export interface Visibility { readonly $: 'Visibility'; readonly hidden: Field<boolean>; readonly flagged: Field<boolean>; readonly moderation: Field<Moderation> }
export interface AnnotationFields {
    readonly $: 'AnnotationFields';
    readonly identity: Identity; readonly content: Content; readonly document: Field<DocumentMetadata>; readonly audit: Audit;
    readonly visibility: Visibility; readonly links: Field<Links>; readonly extensions: List<Member>;
}
export type WriteRequest = { readonly $: 'CreateRequest'; readonly input: AnnotationFields } | { readonly $: 'UpdateRequest'; readonly pathId: string; readonly input: AnnotationFields };
export interface StoredAnnotation { readonly $: 'StoredAnnotation'; readonly fields: AnnotationFields }
export interface WriteResponse { readonly $: 'WriteResponse'; readonly fields: AnnotationFields }
export interface LoadedAnnotation {
    readonly $: 'LoadedAnnotation';
    readonly id: string; readonly text: string; readonly tags: List<string>; readonly targets: List<Target>; readonly group: string; readonly user: string;
    readonly permissions: Permissions; readonly userInfo: Nullable<UserInfo>; readonly hidden: boolean; readonly flagged: boolean; readonly links: Links;
    readonly document: Field<DocumentMetadata>; readonly audit: Audit; readonly references: Field<List<string>>; readonly moderation: Field<Moderation>;
    readonly extensions: List<Member>;
}
export interface WritePlan { readonly $: 'WritePlan'; readonly id: string; readonly response: WriteResponse; readonly stored: StoredAnnotation }
/** The visible parts of a block that loading reads beside its JSON. */
export interface VisibleText { readonly display?: string; readonly comment?: string; readonly tags?: string }

export function absent(): { $: 'AbsentField' };
export function present<A>(value: A): { $: 'PresentField'; value: A };
export function parseJson(text: string): Json;
export function parseJsonPortable(text: unknown): Json;
export function stringifyJson(value: Json): string;
export function nativeJson(value: Json): NativeJson;
export function decodeAnnotation(jsonText: string): AnnotationFields;
export function encodeAnnotation(fields: AnnotationFields): string;
export function createRequest(payload: unknown): WriteRequest;
export function updateRequest(pathId: string, payload: unknown): WriteRequest;
export function prepareWrite(request: WriteRequest, freshId: string): WritePlan;
export function responseObject(response: WriteResponse): NativeJson;
export function storedText(stored: StoredAnnotation): string;
export function loadedObject(loaded: LoadedAnnotation): NativeJson;
export function loadAnnotation(anchor: string, jsonText: string, visible?: VisibleText): LoadedAnnotation;
export function visibleTags(tags: readonly string[]): string;
/** `original` with the native `value` put in, keeping the subtrees (and number spellings) the value leaves as they were. */
export function projectJson(original: Json | undefined, value: unknown): Json;
