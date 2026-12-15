import { injectActivityBridge } from '../../src/lib/activity-bridge'

describe('injectActivityBridge', () => {
  it('inserts the bridge right after the doctype, keeping standards mode', () => {
    const output = injectActivityBridge('<!DOCTYPE html>\n<html><head><title>x</title></head></html>')
    expect(output.startsWith('<!DOCTYPE html><script data-solvead-bridge>')).toBe(true)
  })

  it('never touches "</head>" inside script strings (the old H5P breakage)', () => {
    const html = '<!doctype html><html><head><script>document.write("</head>")</script></head><body></body></html>'
    const output = injectActivityBridge(html)
    expect(output.endsWith(html.slice('<!doctype html>'.length))).toBe(true)
    expect(output.split('data-solvead-bridge').length).toBe(2)
  })

  it('prepends when there is no doctype', () => {
    expect(injectActivityBridge('<p>hi</p>').startsWith('<script data-solvead-bridge>')).toBe(true)
  })
})
