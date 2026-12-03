import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { applyAllOrNothing, leftoverTemps, nodeFileOps, staleStateRecords, stateRecordFile } from './capture-files.utils.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'uih-records-'));
const url = 'http://localhost:4173/states.html';

describe('기록을 모두 바꾸거나 하나도 바꾸지 않는다(BASE-01)', () => {
  test('옛 기록을 지우다 실패하면 이번에 쓴 기록과 앞서 지운 기록을 모두 돌려놓는다', () => {
    const root = folder();
    writeFileSync(join(root, 'a.json'), '전 기록 a');
    writeFileSync(join(root, 'old.json'), '지울 기록');
    // A folder where a file to remove should be makes that removal fail after the other changes are done.
    mkdirSync(join(root, 'broken.json'));
    assert.throws(
      () =>
        applyAllOrNothing({
          writes: [{ file: join(root, 'a.json'), text: '새 기록 a' }, { file: join(root, 'b.json'), text: '새 기록 b' }],
          removals: [join(root, 'old.json'), join(root, 'broken.json')],
        }),
      /되돌렸습니다/,
    );
    assert.equal(readFileSync(join(root, 'a.json'), 'utf8'), '전 기록 a');
    assert.equal(readFileSync(join(root, 'old.json'), 'utf8'), '지울 기록');
    assert.equal(existsSync(join(root, 'b.json')), false);
    assert.deepEqual(readdirSync(root).sort(), ['a.json', 'broken.json', 'old.json']);
  });

  test('되돌리기마저 실패하면 원래 오류와 되돌리지 못한 파일을 함께 알린다', () => {
    const root = folder();
    writeFileSync(join(root, 'a.json'), '전 기록 a');
    const ops = {
      ...nodeFileOps,
      remove: () => {
        throw new Error('지우기 막힘');
      },
      write: (file: string, data: Buffer | string) => {
        if (file.endsWith('a.json')) throw new Error('되쓰기 막힘');
        nodeFileOps.write(file, data);
      },
    };
    assert.throws(
      () => applyAllOrNothing({ writes: [{ file: join(root, 'a.json'), text: '새 기록 a' }], removals: [join(root, 'old.json')] }, ops),
      (error: Error) =>
        /지우기 막힘/.test(error.message) && /되쓰기 막힘/.test(error.message) && error.message.includes(join(root, 'a.json')),
    );
  });

  test('모두 성공하면 쓰고 지우며 임시 파일을 남기지 않는다', () => {
    const root = folder();
    writeFileSync(join(root, 'old.json'), '지울 기록');
    applyAllOrNothing({ writes: [{ file: join(root, 'a.json'), text: '새 기록 a' }], removals: [join(root, 'old.json')] });
    assert.deepEqual(readdirSync(root), ['a.json']);
  });
});

describe('지난 실행이 남긴 임시 파일(BASE-01)', () => {
  test('살아 있지 않은 프로세스의 임시 파일만 고르고, 다른 이름의 파일은 고르지 않는다', () => {
    const root = folder();
    const file = join(root, 'states.json');
    writeFileSync(`${file}.tmp-999999999`, '죽은 실행');
    writeFileSync(`${file}.tmp-${process.pid}`, '살아 있는 실행');
    writeFileSync(join(root, 'states.json.tmp-notes'), '사람이 쓴 파일');
    writeFileSync(join(root, 'other.json.tmp-999999999'), '다른 기록');
    assert.deepEqual(leftoverTemps([file]), [`${file}.tmp-999999999`]);
  });
});

describe('설정에서 빠진 상태의 옛 기록(D-041)', () => {
  const setUp = (stateRecords: unknown, previousUrl = url) => {
    const root = folder();
    const out = join(root, 'states.json');
    writeFileSync(out, JSON.stringify({ url: previousUrl, state: null, stateRecords }));
    for (const name of ['menu-open', 'dialog']) writeFileSync(stateRecordFile(out, name), JSON.stringify({ url, state: name }));
    return { root, out };
  };

  test('바로 앞 기본 기록의 목록에 있던 상태만 지울 거리로 고른다', () => {
    // "dialog" has the same url and state fields but was never listed: a person made it.
    const { out } = setUp(['menu-open']);
    assert.deepEqual(staleStateRecords(out, url, []), [stateRecordFile(out, 'menu-open')]);
  });

  test('지금 설정에 남은 상태는 고르지 않는다', () => {
    const { out } = setUp(['menu-open', 'dialog']);
    assert.deepEqual(staleStateRecords(out, url, ['menu-open']), [stateRecordFile(out, 'dialog')]);
  });

  test('목록이 없거나, 다른 주소의 기록이거나, 상태 이름 꼴이 아니면 아무것도 고르지 않는다', () => {
    assert.deepEqual(staleStateRecords(setUp(undefined).out, url, []), []);
    assert.deepEqual(staleStateRecords(setUp(['menu-open'], 'http://localhost:4173/other.html').out, url, []), []);
    // A name with a path in it would point into another folder: states.../escape.json.
    const { out } = setUp(['../escape']);
    mkdirSync(dirname(stateRecordFile(out, '../escape')));
    writeFileSync(stateRecordFile(out, '../escape'), JSON.stringify({ url, state: '../escape' }));
    assert.deepEqual(staleStateRecords(out, url, []), []);
  });

  test('목록에 있어도 파일 안의 url 과 state 가 맞지 않으면 고르지 않는다', () => {
    const { out } = setUp(['menu-open']);
    writeFileSync(stateRecordFile(out, 'menu-open'), JSON.stringify({ note: '사람이 덮어쓴 파일' }));
    assert.deepEqual(staleStateRecords(out, url, []), []);
  });
});
