import type { CrawlModule } from './types';

type FormSnapshot = {
    action: string | null;
    method: string | null;
    inputs: Array<{
        name: string | null;
        id: string | null;
        type: string;
        required: boolean;
        minLength: number | null;
        maxLength: number | null;
        pattern: string | null;
        min: string | null;
        max: string | null;
        step: string | null;
        placeholder: string | null;
        autocomplete: string | null;
        ariaRequired: boolean;
    }>;
    textareas: Array<{
        name: string | null;
        id: string | null;
        required: boolean;
        minLength: number | null;
        maxLength: number | null;
        placeholder: string | null;
        ariaRequired: boolean;
    }>;
    selects: Array<{
        name: string | null;
        id: string | null;
        required: boolean;
        multiple: boolean;
        ariaRequired: boolean;
        options: Array<{
            value: string;
            label: string;
            disabled: boolean;
            selected: boolean;
        }>;
    }>;
    fileInputs: Array<{
        name: string | null;
        id: string | null;
        multiple: boolean;
        accept: string | null;
        required: boolean;
        ariaRequired: boolean;
    }>;
};

const formsModule: CrawlModule = {
    name: 'forms',
    async run({ page }) {
        const forms = await page.$$eval('form', (formNodes) => {
            const results: FormSnapshot[] = [];

            for (const form of formNodes) {
                const inputs: FormSnapshot['inputs'] = [];
                const inputNodes = form.querySelectorAll<HTMLInputElement>('input');
                for (const input of inputNodes) {
                    const ariaRequired =
                        input.getAttribute('aria-required') === 'true' ||
                        input.hasAttribute('required');
                    inputs.push({
                        name: input.getAttribute('name'),
                        id: input.getAttribute('id'),
                        type: (input.getAttribute('type') || 'text').toLowerCase(),
                        required: input.required,
                        minLength: input.minLength >= 0 ? input.minLength : null,
                        maxLength: input.maxLength >= 0 ? input.maxLength : null,
                        pattern: input.getAttribute('pattern'),
                        min: input.getAttribute('min'),
                        max: input.getAttribute('max'),
                        step: input.getAttribute('step'),
                        placeholder: input.getAttribute('placeholder'),
                        autocomplete: input.getAttribute('autocomplete'),
                        ariaRequired,
                    });
                }

                const textareas: FormSnapshot['textareas'] = [];
                const textareaNodes = form.querySelectorAll<HTMLTextAreaElement>('textarea');
                for (const textarea of textareaNodes) {
                    const ariaRequired =
                        textarea.getAttribute('aria-required') === 'true' ||
                        textarea.hasAttribute('required');
                    textareas.push({
                        name: textarea.getAttribute('name'),
                        id: textarea.getAttribute('id'),
                        required: textarea.required,
                        minLength: textarea.minLength >= 0 ? textarea.minLength : null,
                        maxLength: textarea.maxLength >= 0 ? textarea.maxLength : null,
                        placeholder: textarea.getAttribute('placeholder'),
                        ariaRequired,
                    });
                }

                const selects: FormSnapshot['selects'] = [];
                const selectNodes = form.querySelectorAll<HTMLSelectElement>('select');
                for (const select of selectNodes) {
                    const ariaRequired =
                        select.getAttribute('aria-required') === 'true' ||
                        select.hasAttribute('required');
                    const options: FormSnapshot['selects'][number]['options'] = [];
                    for (const option of Array.from(select.options)) {
                        options.push({
                            value: option.value,
                            label: option.label,
                            disabled: option.disabled,
                            selected: option.selected,
                        });
                    }
                    selects.push({
                        name: select.getAttribute('name'),
                        id: select.getAttribute('id'),
                        required: select.required,
                        multiple: select.multiple,
                        ariaRequired,
                        options,
                    });
                }

                const fileInputs: FormSnapshot['fileInputs'] = [];
                const fileInputNodes =
                    form.querySelectorAll<HTMLInputElement>('input[type="file"]');
                for (const input of fileInputNodes) {
                    const ariaRequired =
                        input.getAttribute('aria-required') === 'true' ||
                        input.hasAttribute('required');
                    fileInputs.push({
                        name: input.getAttribute('name'),
                        id: input.getAttribute('id'),
                        multiple: input.multiple,
                        accept: input.getAttribute('accept'),
                        required: input.required,
                        ariaRequired,
                    });
                }

                results.push({
                    action: form.getAttribute('action'),
                    method: form.getAttribute('method'),
                    inputs,
                    textareas,
                    selects,
                    fileInputs,
                });
            }

            return results;
        });

        return { forms };
    },
};

export default formsModule;
