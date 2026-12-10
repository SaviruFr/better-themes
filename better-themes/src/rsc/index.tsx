"use client";

import {
	ThemeContext as RootThemeContext,
	ThemeProvider as RootThemeProvider,
	useTheme as rootUseTheme,
} from "../index";
import type {
	Attribute as RootAttribute,
	StorageInterface as RootStorageInterface,
	ThemeProviderProps as RootThemeProviderProps,
	UseThemeProps as RootUseThemeProps,
} from "../index";

/** @deprecated Import from "better-themes" instead */
export const ThemeContext = RootThemeContext;
/** @deprecated Import from "better-themes" instead */
export const ThemeProvider = RootThemeProvider;
/** @deprecated Import from "better-themes" instead */
export const useTheme = rootUseTheme;
/** @deprecated Import from "better-themes" instead */
export type Attribute = RootAttribute;
/** @deprecated Import from "better-themes" instead */
export type StorageInterface = RootStorageInterface;
/** @deprecated Import from "better-themes" instead */
export type ThemeProviderProps = RootThemeProviderProps;
/** @deprecated Import from "better-themes" instead */
export type UseThemeProps = RootUseThemeProps;
