"""루미나 외국어 전체 51문단 ZIP을 검수용 폴더에 정리한다. Python 3 표준 라이브러리 사용."""
import argparse, io, re, wave, zipfile
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('language', choices=['en', 'ja', 'zh-CN'])
    parser.add_argument('archive', type=Path, help='타입캐스트에서 내보낸 51개 WAV ZIP')
    parser.add_argument('guide', type=Path, help='기획서.md 또는 음성-제작-방법.md')
    parser.add_argument('output', type=Path, help='검수용 폴더')
    args = parser.parse_args()
    guide = args.guide.read_text(encoding='utf-8').split('### 51개 음성 파일 경로표')[-1]
    rows = re.findall(r'^\| (\d+) \| (\d+) \| `([a-z_0-9-]+/[a-z_0-9-]+\.wav)` \|$', guide, re.M)
    if ([(int(a),int(b)) for a,b,_ in rows] != [(i+1,i) for i in range(51)]
            or len({name for _,_,name in rows}) != 51):
        parser.error('기획서의 51개 경로표를 확인하세요.')
    data = {}
    with zipfile.ZipFile(args.archive) as z:
        for entry in z.infolist():
            if not entry.filename.lower().endswith('.wav'):
                continue
            match = re.match(r'audio_(\d+)(?:_|\.)',Path(entry.filename).name)
            if not match or int(match[1]) in data or entry.file_size > 10000000:
                parser.error('이름, 중복 번호 또는 크기 확인 필요 '+entry.filename)
            raw = z.read(entry)
            with wave.open(io.BytesIO(raw)) as w:
                frames = w.readframes(w.getnframes())
                if (w.getframerate()!=44100 or w.getsampwidth()!=2 or not any(frames)
                        or len(frames)!=w.getnframes()*2*w.getnchannels()):
                    parser.error('음질, 무음 또는 손상 확인 필요 '+entry.filename)
            data[int(match[1])] = raw
    if set(data)!=set(range(51)) or len(set(data.values()))!=51:
        parser.error('누락 또는 중복된 음원이 있습니다.')
    dest = args.output / args.language
    dest.mkdir(parents=True,exist_ok=False)
    for _,i,name in rows:
        target=dest/name
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(data[int(i)])
    print('51개 파일 정리 완료. 게임 반영 전 대사와 성우를 확인하세요.',dest)

if __name__ == '__main__':
    main()
