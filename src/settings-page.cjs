'use strict'

function formatCopy(format, t) {
  if (format === 'yaml') return { title: t('formatYaml'), description: t('formatYamlDescription') }
  if (format === 'json') return { title: t('formatJson'), description: t('formatJsonDescription') }
  return { title: t('formatRaw'), description: t('formatRawDescription') }
}

function noticeText(snapshot, t) {
  if (snapshot.status === 'loading') return t('settingsLoading')
  if (snapshot.status === 'unavailable') return t('settingsUnavailable')
  if (snapshot.writing) return t('settingsSaving')
  if (snapshot.notice === 'saved') return t('settingsSaved')
  if (snapshot.notice === 'rejected') return t('settingsRejected')
  if (snapshot.notice === 'failed') return t('settingsFailed')
  if (!snapshot.writable) return t('settingsReadOnly')
  return ''
}

function createSettingsPage(React) {
  const h = React.createElement

  function ArrowIcon({ up }) {
    return h('svg', {
      viewBox: '0 0 16 16',
      width: 14,
      height: 14,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      'aria-hidden': 'true',
      focusable: 'false',
    }, h('path', {
      d: up ? 'M8 12V4M4.5 7.5 8 4l3.5 3.5' : 'M8 4v8M4.5 8.5 8 12l3.5-3.5',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }))
  }

  function SettingsPage({ t, controller }) {
    const snapshot = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
    const status = noticeText(snapshot, t)
    const statusKind = snapshot.notice === 'rejected' || snapshot.notice === 'failed'
      ? 'error'
      : !snapshot.writable ? 'readonly' : undefined
    const loading = snapshot.status === 'loading' || snapshot.status === 'unavailable'
    const disabled = !snapshot.canWrite || snapshot.writing

    return h('div', { className: 'dsh-toolview-fmt-settings' },
      h('header', { className: 'dsh-toolview-fmt-settings-head' },
        h('h2', { id: 'dsh-toolview-fmt-settings-title', className: 'dsh-toolview-fmt-settings-title' }, t('settingsTitle')),
        h('p', { className: 'dsh-toolview-fmt-settings-intro' }, t('settingsIntro')),
        h('p', { className: 'dsh-toolview-fmt-settings-rule' }, t('settingsRule'))),
      loading
        ? null
        : h('div', { className: 'dsh-toolview-fmt-settings-policy' },
          h('div', { className: 'dsh-toolview-fmt-settings-option' },
            h('div', { className: 'dsh-toolview-fmt-settings-option-copy' },
              h('span', {
                id: 'dsh-toolview-fmt-settings-auto-yaml-label',
                className: 'dsh-toolview-fmt-settings-name',
              }, t('settingsAutoYaml')),
              h('span', {
                id: 'dsh-toolview-fmt-settings-auto-yaml-description',
                className: 'dsh-toolview-fmt-settings-description',
              }, t('settingsAutoYamlDescription'))),
            h('button', {
              type: 'button',
              role: 'switch',
              className: 'dsh-toolview-fmt-settings-switch',
              'aria-checked': snapshot.autoConvertYaml,
              'aria-labelledby': 'dsh-toolview-fmt-settings-auto-yaml-label',
              'aria-describedby': 'dsh-toolview-fmt-settings-auto-yaml-description',
              disabled,
              onClick: () => { void controller.setAutoConvertYaml(!snapshot.autoConvertYaml) },
            }, h('span', { className: 'dsh-toolview-fmt-settings-switch-thumb', 'aria-hidden': 'true' }))),
          h('ol', {
            className: 'dsh-toolview-fmt-settings-list',
            'aria-labelledby': 'dsh-toolview-fmt-settings-title',
          }, snapshot.rows.map(row => {
            const copy = formatCopy(row.format, t)
            const yamlSkipped = row.format === 'yaml' && !snapshot.autoConvertYaml
            const warning = yamlSkipped
              ? t('settingsYamlSkipped')
              : row.unreachable ? t('settingsUnreachable') : null
            return h('li', {
              key: row.format,
              className: 'dsh-toolview-fmt-settings-row',
              'data-format': row.format,
              'data-unreachable': row.unreachable || undefined,
              'data-skipped': yamlSkipped || undefined,
            },
            h('span', { className: 'dsh-toolview-fmt-settings-position', 'aria-hidden': 'true' }, String(row.index + 1)),
            h('div', { className: 'dsh-toolview-fmt-settings-copy' },
              h('span', { className: 'dsh-toolview-fmt-settings-name' }, copy.title),
              h('span', { className: 'dsh-toolview-fmt-settings-description' }, copy.description),
              warning === null
                ? null
                : h('span', { className: 'dsh-toolview-fmt-settings-warning' }, warning)),
            h('div', { className: 'dsh-toolview-fmt-settings-actions' },
              h('button', {
                type: 'button',
                className: 'dsh-toolview-fmt-settings-move',
                'aria-label': t('moveUp', { format: copy.title }),
                title: t('moveUp', { format: copy.title }),
                disabled: disabled || row.index === 0,
                onClick: () => { void controller.move(row.format, -1) },
              }, h(ArrowIcon, { up: true })),
              h('button', {
                type: 'button',
                className: 'dsh-toolview-fmt-settings-move',
                'aria-label': t('moveDown', { format: copy.title }),
                title: t('moveDown', { format: copy.title }),
                disabled: disabled || row.index === snapshot.order.length - 1,
                onClick: () => { void controller.move(row.format, 1) },
              }, h(ArrowIcon, { up: false }))))
          }))),
      h('p', {
        className: 'dsh-toolview-fmt-settings-status',
        'data-kind': statusKind,
        role: 'status',
        'aria-live': 'polite',
      }, status))
  }

  return SettingsPage
}

module.exports = { createSettingsPage }
