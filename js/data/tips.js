/* Mẹo riêng cho người Việt — lỗi phát âm & ngữ pháp thường gặp.
   Mỗi ngày app hiển thị 1 mẹo theo thứ tự xoay vòng. */
window.TIPS = [
  {
    id: 'final-s',
    title: 'Âm cuối /s/ và /z/ — lỗi phổ biến số 1',
    body: 'Tiếng Việt không có phụ âm cuối /s/, nên người Việt hay nuốt mất: "books" thành "boo", "goes" thành "go". Người nghe mất luôn thông tin số nhiều và thì. Hãy tập giữ hơi và bật nhẹ âm cuối.',
    drill: ['books', 'cats', 'works', 'goes', 'needs', 'jobs'],
    note: 'Sau âm vô thanh (p, t, k, f) đọc /s/. Sau âm hữu thanh (b, d, g, n, m, l, nguyên âm) đọc /z/.'
  },
  {
    id: 'final-ed',
    title: 'Đuôi -ed có 3 cách đọc',
    body: '"Worked" đọc /wɜːkt/ chứ không phải "wa-ked". Đuôi -ed chỉ thành một âm tiết riêng (/ɪd/) khi động từ kết thúc bằng t hoặc d.',
    drill: ['worked', 'stopped', 'watched', 'played', 'needed', 'wanted'],
    note: '/t/ sau p,k,f,s,sh,ch — /ɪd/ sau t,d — /d/ với phần còn lại.'
  },
  {
    id: 'th-sound',
    title: 'Âm /θ/ và /ð/ — đặt lưỡi giữa hai hàm răng',
    body: 'Người Việt hay đổi "think" thành "tink" hoặc "sink", "this" thành "dis". Hai âm này bắt buộc phải thè nhẹ đầu lưỡi chạm răng cửa trên.',
    drill: ['think', 'thank', 'three', 'this', 'that', 'there'],
    note: '/θ/ vô thanh: think, thank. /ð/ hữu thanh (rung cổ họng): this, that, mother.'
  },
  {
    id: 'ending-consonants',
    title: 'Phụ âm cuối /t/, /k/, /p/, /l/ — bật nhẹ, đừng nuốt',
    body: 'Tiếng Việt có phụ âm cuối nhưng không bật hơi. "Nice" dễ thành "nai", "milk" thành "miu". Hãy dừng lại nửa nhịp ở âm cuối khi mới luyện.',
    drill: ['nice', 'milk', 'help', 'stop', 'tall', 'cold'],
    note: 'Mẹo: đọc chậm, thêm một hơi rất nhẹ sau âm cuối, rồi rút ngắn dần.'
  },
  {
    id: 'word-stress',
    title: 'Trọng âm quan trọng hơn bạn nghĩ',
    body: 'Tiếng Việt là ngôn ngữ thanh điệu, mọi âm tiết đều rõ như nhau. Tiếng Anh thì nhấn một âm tiết và nuốt phần còn lại. Nói "PHOtograph" và "phoTOgrapher" sai trọng âm là người nghe không hiểu.',
    drill: ['PHOtograph', 'phoTOgrapher', 'photoGRAPHic', 'comFORtable', 'deVElop', 'INteresting'],
    note: 'Danh từ 2 âm tiết thường nhấn âm 1 (REcord), động từ nhấn âm 2 (reCORD).'
  },
  {
    id: 'no-plural',
    title: 'Danh từ số nhiều — tiếng Việt không có nên hay quên',
    body: '"I have two book" là lỗi do dịch thẳng từ "Tôi có hai quyển sách". Tiếng Việt dùng số từ, tiếng Anh bắt buộc đổi dạng danh từ.',
    drill: ['two books', 'many people', 'three children', 'some problems', 'a few ideas'],
    note: 'Luôn tự hỏi: danh từ này đếm được không? Nếu có và nhiều hơn 1 thì phải thêm -s/-es.'
  },
  {
    id: 'verb-tense',
    title: 'Chia thì — tiếng Việt dùng "đã/đang/sẽ", tiếng Anh đổi động từ',
    body: '"Yesterday I go to school" sai vì tiếng Việt chỉ cần thêm "hôm qua". Tiếng Anh bắt buộc đổi go thành went.',
    drill: ['I went yesterday', 'She works every day', 'They have finished', 'We are working now'],
    note: 'Thấy yesterday / last week / ago thì động từ phải ở quá khứ, không có ngoại lệ.'
  },
  {
    id: 'articles',
    title: 'Mạo từ a / an / the — tiếng Việt không có',
    body: 'Người Việt hay bỏ hẳn mạo từ: "I am student". Đúng là "I am a student". Dùng "a/an" khi lần đầu nhắc tới, "the" khi cả hai bên đã biết đang nói về cái nào.',
    drill: ['a student', 'an hour', 'the manager', 'a university', 'an umbrella'],
    note: 'a hay an phụ thuộc vào ÂM đầu, không phải chữ cái: an hour (âm /aʊ/), a university (âm /j/).'
  },
  {
    id: 'adjective-order',
    title: 'Tính từ đứng trước danh từ',
    body: 'Tiếng Việt nói "áo đỏ", tiếng Anh nói "red shirt". Người mới học rất hay viết ngược: "shirt red".',
    drill: ['a red shirt', 'a big house', 'an old friend', 'a beautiful city'],
    note: 'Nhiều tính từ thì theo thứ tự: ý kiến - kích cỡ - tuổi - màu sắc (a beautiful big old red car).'
  },
  {
    id: 'subject-verb',
    title: 'He / She / It thì động từ thêm -s',
    body: '"She go to work" là lỗi kinh điển. Chỉ ngôi thứ ba số ít ở thì hiện tại đơn mới thêm -s, và đây là chỗ người Việt sai nhiều nhất khi nói nhanh.',
    drill: ['She goes', 'He works', 'It takes', 'My brother lives', 'The company needs'],
    note: 'Mẹo kiểm tra nhanh: he/she/it + động từ -s. I/you/we/they + động từ nguyên thể.'
  },
  {
    id: 'false-friends',
    title: 'Những từ hay bị dịch sai',
    body: 'Dịch từng chữ từ tiếng Việt tạo ra câu người bản xứ không hiểu. Ví dụ "Tôi rất thích" không phải "I very like" mà là "I like it a lot".',
    drill: ['I like it a lot', 'It depends on you', 'I am interested in it', 'He is good at maths'],
    note: 'Học theo cụm (collocation), đừng học từ rời: "make a decision", "take a photo", "do homework".'
  },
  {
    id: 'linking',
    title: 'Nối âm — vì sao nghe người bản xứ nói như một chuỗi',
    body: '"What is it?" nghe thành "wha-ti-zit". Phụ âm cuối của từ trước nối sang nguyên âm đầu của từ sau. Không tập nối âm thì nghe mãi vẫn rời rạc.',
    drill: ['an apple', 'turn it off', 'pick it up', 'look at it', 'come on in'],
    note: 'Tập bằng cách nghe chậm 0.75x rồi nhại lại nguyên cụm, không tách từng từ.'
  },
  {
    id: 'minimal-pairs',
    title: 'Cặp âm dễ nhầm: /i:/ và /ɪ/',
    body: 'Sheep (con cừu) và ship (con tàu) khác nhau ở độ dài và độ căng của nguyên âm. Người Việt hay đọc cả hai giống nhau.',
    drill: ['sheep / ship', 'beach / bitch', 'feel / fill', 'leave / live', 'seat / sit'],
    note: '/i:/ dài, môi căng rộng. /ɪ/ ngắn, môi thả lỏng gần như âm "ơ-i".'
  },
  {
    id: 'question-form',
    title: 'Câu hỏi phải đảo trật tự',
    body: '"You are ready?" chỉ dùng được khi lên giọng trong hội thoại thân mật. Câu hỏi chuẩn là "Are you ready?". Với động thường phải mượn do/does/did.',
    drill: ['Are you ready?', 'Do you understand?', 'Did she call?', 'Does it work?', 'Have you finished?'],
    note: 'Câu hỏi có from/what/where vẫn phải đảo: "Where do you live?" chứ không phải "Where you live?".'
  }
];
