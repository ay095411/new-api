/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { SideDrawerSection } from '@/components/drawer-layout'
import { TagInput } from '@/components/tag-input'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { parseResolutionPrices } from '@/features/pricing/lib/resolution-price'

import type { ModelFormValues } from '../../lib/model-form'
import { TagColorSwatchPopover } from './colored-tag-input'

export function ModelCardSpecFields() {
  const { control } = useFormContext<ModelFormValues>()
  const { t } = useTranslation()
  const metricFields = [
    { name: 'images', label: t('Reference images'), placeholder: '30' },
    { name: 'videos', label: t('Reference videos'), placeholder: '10' },
    { name: 'audios', label: t('Reference audio'), placeholder: '10' },
    { name: 'duration', label: t('Generation time'), placeholder: '4-30s' },
  ] as const

  const noteFields = [
    {
      name: 'priceNoteLeft',
      label: t('Pricing footer left'),
      placeholder: t('e.g. Billed per second'),
    },
    {
      name: 'priceNoteCenter',
      label: t('Pricing footer center'),
      placeholder: t('e.g. Same price across durations'),
    },
    {
      name: 'priceNoteRight',
      label: t('Pricing footer right'),
      placeholder: t('e.g. Reference video free'),
    },
  ] as const

  const resolutionPriceFields = [
    {
      name: 'resolutionPrices' as const,
      label: t('Resolution prices'),
      placeholder: t('Example: {{value}}', { value: '480p=0.2, 720p=0.5' }),
    },
  ] as const
  const resolutionPriceHelp = t(
    'Enter |resolution=price| pairs separated by commas, for example |480p=0.2, 720p=0.5|.'
  ).replaceAll('|', ' ')
  const resolutionPriceError = t(
    'Use resolution=price entries separated by commas.'
  )

  const resolutionFields = [
    {
      name: 'resolutions' as const,
      label: t('Supported resolutions'),
      placeholder: t('Example: {{value}}', { value: '480p, 720p, 768p' }),
      description: t(
        'List the resolutions configured for this model in the plugin channel to filter prices on the card.'
      ),
    },
    {
      name: 'pausedResolutions' as const,
      label: t('Paused tiers'),
      placeholder: t('Example: {{value}}', { value: '1080P, 4K' }),
      description: t(
        'Marks matching resolutions as paused on the card and in the cost estimator.'
      ),
    },
  ] as const

  const splitTagList = (values: string[]) => {
    const items = values
      .flatMap((value) => value.split(/[,，]/))
      .map((value) => value.trim())
      .filter(Boolean)
    return [...new Set(items)]
  }

  return (
    <SideDrawerSection>
      <div className='space-y-1'>
        <h3 className='text-sm font-semibold'>
          {t('Model card specifications')}
        </h3>
        <p className='text-muted-foreground text-xs'>
          {t(
            'Dynamically displayed on all model cards. Leave blank to hide; enter 0 to show as unavailable.'
          )}
        </p>
      </div>

      <div className='grid gap-4 sm:grid-cols-2'>
        <FormField
          control={control}
          name='cornerBadge'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('Corner badge')}</FormLabel>
              <div className='flex items-center gap-2'>
                <FormControl>
                  <Input
                    {...field}
                    value={field.value ?? ''}
                    placeholder={t('e.g. Official relay')}
                  />
                </FormControl>
                <FormField
                  control={control}
                  name='cornerBadgeColor'
                  render={({ field: colorField }) => (
                    <TagColorSwatchPopover
                      tag={field.value?.trim() || t('Corner badge')}
                      color={colorField.value ?? ''}
                      disabled={field.disabled}
                      triggerClassName='size-8 rounded-md hover:scale-100'
                      iconClassName='size-3.5'
                      onSelect={colorField.onChange}
                    />
                  )}
                />
              </div>
              <FormDescription>
                {t(
                  'Optional ribbon shown at the top-right corner of the card.'
                )}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name='cardNotice'
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('Card notice')}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value ?? ''}
                  placeholder={t('e.g. 4-30s · Reference video free')}
                />
              </FormControl>
              <FormDescription>
                {t('Short highlight bar shown below pricing on the card.')}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        {metricFields.map(({ name, label, placeholder }) => (
          <FormField
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    value={field.value ?? ''}
                    placeholder={placeholder}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
      </div>

      <div className='grid gap-4 sm:grid-cols-2'>
        {resolutionFields.map(({ name, label, placeholder, description }) => (
          <FormField
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <fieldset className='min-w-0 space-y-2'>
                <legend className='text-sm font-medium'>{label}</legend>
                <TagInput
                  value={field.value}
                  placeholder={placeholder}
                  disabled={field.disabled}
                  onChange={(values) => field.onChange(splitTagList(values))}
                />
                <p className='text-muted-foreground text-xs'>{description}</p>
              </fieldset>
            )}
          />
        ))}
      </div>

      <div className='grid gap-4 sm:grid-cols-3'>
        {noteFields.map(({ name, label, placeholder }) => (
          <FormField
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    value={field.value ?? ''}
                    placeholder={placeholder}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
      </div>

      <div className='grid gap-4 sm:grid-cols-2'>
        {resolutionPriceFields.map(({ name, label, placeholder }) => (
          <FormField
            key={name}
            control={control}
            name={name}
            render={({ field, fieldState }) => (
              <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    value={field.value ?? ''}
                    placeholder={placeholder}
                    onChange={field.onChange}
                    aria-invalid={fieldState.invalid || undefined}
                  />
                </FormControl>
                <p className='text-muted-foreground font-mono text-[10px]'>
                  {field.value
                    ? parseResolutionPrices(field.value) || resolutionPriceError
                    : ''}
                </p>
                <FormDescription>{resolutionPriceHelp}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
      </div>
    </SideDrawerSection>
  )
}
