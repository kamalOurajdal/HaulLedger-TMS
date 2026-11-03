import { AppRessource } from '../../core/config/domain-options';

/** Policies describe availability; registered handlers own dialogs and API commands. */
export interface ResourceActionDefinition<T, A extends string> {
  readonly id: A;
  readonly label: string;
  readonly icon: string;
  readonly visible?: (record: T) => boolean;
  readonly disabled?: (record: T) => boolean;
  readonly destructive?: boolean;
  readonly permission?: AppRessource;
  readonly authorized?: (record: T) => boolean;
}

export type ResourceActionHandlers<T, A extends string> = Partial<
  Record<A, (record: T) => unknown>
>;
