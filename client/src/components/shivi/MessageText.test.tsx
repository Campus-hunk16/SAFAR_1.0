import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import MessageText from './MessageText';

const html = (text: string) => renderToStaticMarkup(<MessageText text={text} />);

describe('MessageText', () => {
  it('renders paragraphs, bullet lists, numbered lists and bold', () => {
    const out = html('Hello **Asha**!\nSecond line\n\n- Carry water\n- Start early\n\n1. Book\n2. Pack');
    expect(out).toContain('<p>Hello <strong class="font-semibold">Asha</strong>!<br/>Second line</p>');
    expect(out).toContain('<ul class="list-disc space-y-1 pl-5"><li>Carry water</li><li>Start early</li></ul>');
    expect(out).toContain('<ol class="list-decimal space-y-1 pl-5"><li>Book</li><li>Pack</li></ol>');
  });

  it('never turns model output into real HTML', () => {
    const out = html('<img src=x onerror="alert(1)"> **<script>alert(2)</script>**');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(out).toContain('&lt;script&gt;');
  });
});
