import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';

type Lesson = { id:string; title:string; level:number; topic:string; minutes:number; objective:string; theory:string; task:string; fen:string; from:Square; to:Square; answer:string; };
const levels = [
  {name:'Beginner',vi:'Người mới',desc:'Làm chủ bàn cờ, luật chơi và các quân cờ.'},
  {name:'Intermediate',vi:'Cơ bản nâng cao',desc:'Nắm nguyên tắc khai cuộc và chiến thuật nền tảng.'},
  {name:'Advanced',vi:'Nâng cao',desc:'Tính toán biến thể, chiến lược và tấn công.'},
  {name:'Expert',vi:'Chuyên sâu',desc:'Hiểu sâu thế trận, cấu trúc Tốt và tàn cuộc.'},
  {name:'Master',vi:'Chuyên gia',desc:'Phân tích ván đấu và tư duy chiến lược cấp cao.'}
];
const lessonData: Lesson[] = [
{id:'coordinates',title:'Bàn cờ và tọa độ',level:1,topic:'Nền tảng',minutes:4,objective:'Đọc đúng tên ô trên bàn cờ.',theory:'Bàn cờ có 8 cột a–h và 8 hàng 1–8. Mỗi ô được gọi bằng chữ cột rồi đến số hàng, ví dụ e4.',task:'Di chuyển Tốt từ e2 đến e4.',fen:'4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',from:'e2',to:'e4',answer:'e4'},
{id:'pawn',title:'Quân Tốt',level:1,topic:'Quân cờ',minutes:4,objective:'Biết đi thẳng, ăn chéo và đi hai ô ở nước đầu.',theory:'Tốt đi thẳng một ô; từ vị trí ban đầu có thể đi hai ô nếu đường trống. Tốt bắt quân chéo một ô.',task:'Đưa Tốt e2 lên e4.',fen:'4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',from:'e2',to:'e4',answer:'e4'},
{id:'knight',title:'Quân Mã',level:1,topic:'Quân cờ',minutes:3,objective:'Nhận biết nước đi hình chữ L.',theory:'Mã đi hai ô theo hàng hoặc cột rồi rẽ một ô. Mã có thể nhảy qua quân khác.',task:'Đưa Mã b1 đến c3.',fen:'4k3/8/8/8/8/8/8/1N2K3 w - - 0 1',from:'b1',to:'c3',answer:'Nc3'},
{id:'bishop',title:'Quân Tượng',level:1,topic:'Quân cờ',minutes:3,objective:'Di chuyển Tượng theo đường chéo.',theory:'Tượng đi chéo nhiều ô nếu không bị quân cản. Tượng luôn ở trên một màu ô.',task:'Đưa Tượng c1 đến f4.',fen:'4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',from:'c1',to:'f4',answer:'Bf4'},
{id:'rook',title:'Quân Xe',level:1,topic:'Quân cờ',minutes:3,objective:'Di chuyển Xe theo hàng và cột.',theory:'Xe đi ngang hoặc dọc không giới hạn nếu đường đi thông thoáng.',task:'Đưa Xe a1 đến a6.',fen:'4k3/8/8/8/8/8/8/R3K3 w - - 0 1',from:'a1',to:'a6',answer:'Ra6'},
{id:'queen',title:'Quân Hậu',level:1,topic:'Quân cờ',minutes:3,objective:'Kết hợp cách đi của Xe và Tượng.',theory:'Hậu đi ngang, dọc và chéo. Hãy phát triển quân nhẹ trước khi đưa Hậu ra quá sớm.',task:'Đưa Hậu d1 đến h5.',fen:'4k3/8/8/8/8/8/8/3QK3 w - - 0 1',from:'d1',to:'h5',answer:'Qh5'},
{id:'king',title:'Quân Vua',level:1,topic:'Quân cờ',minutes:3,objective:'Di chuyển Vua an toàn.',theory:'Vua đi một ô theo mọi hướng nhưng không được đi vào ô đang bị đối phương khống chế.',task:'Di chuyển Vua e1 đến e2.',fen:'4k3/8/8/8/8/8/4K3/8 w - - 0 1',from:'e2',to:'e3',answer:'Ke3'},
{id:'checkmate',title:'Chiếu và chiếu hết',level:1,topic:'Luật chơi',minutes:5,objective:'Phân biệt chiếu vua và chiếu hết.',theory:'Khi bị chiếu, phải bắt quân chiếu, chắn đường chiếu hoặc di chuyển Vua. Nếu không có cách hợp lệ, đó là chiếu hết.',task:'Học viên thực hành nước Qg7# trong thế minh họa.',fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',from:'g6',to:'g7',answer:'Qg7#'},
{id:'castling',title:'Nhập thành',level:1,topic:'Luật chơi',minutes:4,objective:'Hiểu điều kiện nhập thành.',theory:'Vua và Xe chưa di chuyển, đường đi trống, Vua không bị chiếu và không đi qua ô bị khống chế.',task:'Nhập thành gần: Vua e1 đến g1.',fen:'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',from:'e1',to:'g1',answer:'O-O'},
{id:'promotion',title:'Phong cấp',level:1,topic:'Luật chơi',minutes:3,objective:'Biết cách phong Tốt khi đến hàng cuối.',theory:'Tốt tới hàng cuối phải phong thành Hậu, Xe, Tượng hoặc Mã; thường chọn Hậu.',task:'Đưa Tốt a7 lên a8 và phong Hậu.',fen:'4k3/P7/8/8/8/8/8/4K3 w - - 0 1',from:'a7',to:'a8',answer:'a8=Q'},
{id:'enpassant',title:'Bắt tốt qua đường',level:1,topic:'Luật chơi',minutes:4,objective:'Nhận diện điều kiện bắt tốt qua đường.',theory:'Nếu Tốt đối phương vừa đi hai ô và đứng cạnh Tốt của bạn, bạn có thể bắt nó như thể nó chỉ đi một ô; phải thực hiện ngay ở nước kế tiếp.',task:'Quan sát ví dụ và thử nước bắt tốt qua đường.',fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',from:'e5',to:'d6',answer:'exd6'},
{id:'draws',title:'Các trường hợp hòa',level:1,topic:'Luật chơi',minutes:4,objective:'Nhận biết các trường hợp hòa phổ biến.',theory:'Hòa có thể do hết nước hợp lệ nhưng không bị chiếu, lặp lại thế cờ, luật 50 nước, thiếu lực lượng chiếu hết hoặc thỏa thuận hòa.',task:'Đọc các ví dụ và phân biệt stalemate với checkmate.',fen:'7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',from:'h8',to:'h7',answer:'Thế hòa do hết nước'},
{id:'center',title:'Kiểm soát trung tâm',level:2,topic:'Khai cuộc',minutes:5,objective:'Chiếm và kiểm soát các ô trung tâm.',theory:'Các ô d4, e4, d5, e5 giúp quân cơ động. Tốt trung tâm và quân nhẹ phối hợp để kiểm soát chúng.',task:'Chơi e4 để tranh chấp trung tâm.',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',from:'e2',to:'e4',answer:'e4'},
{id:'development',title:'Phát triển quân',level:2,topic:'Khai cuộc',minutes:5,objective:'Đưa Mã và Tượng vào vị trí hoạt động.',theory:'Phát triển quân nhẹ sớm, tránh đi một quân nhiều lần không cần thiết và hạn chế đưa Hậu ra sớm.',task:'Phát triển Mã g1 đến f3.',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',from:'g1',to:'f3',answer:'Nf3'},
{id:'king-safety',title:'Bảo vệ Vua',level:2,topic:'Khai cuộc',minutes:4,objective:'Nhận biết thời điểm cần nhập thành.',theory:'Vua ở trung tâm dễ bị tấn công. Nhập thành thường giúp đưa Vua vào vị trí an toàn và kết nối Xe.',task:'Thực hành nhập thành ngắn.',fen:'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',from:'e1',to:'g1',answer:'O-O'},
{id:'fork',title:'Đòn tấn công kép',level:2,topic:'Chiến thuật',minutes:5,objective:'Tìm nước tấn công đồng thời hai mục tiêu.',theory:'Đòn tấn công kép tạo hai mối đe dọa cùng lúc, khiến đối phương khó bảo vệ cả hai.',task:'Đưa Mã c3 đến d5 để tạo đòn tấn công kép minh họa.',fen:'4k3/8/8/8/2N5/8/8/4K2r w - - 0 1',from:'c4',to:'d6',answer:'Nd6+'},
{id:'pin',title:'Ghim quân',level:2,topic:'Chiến thuật',minutes:5,objective:'Nhận biết quân bị ghim vào Vua hoặc quân giá trị.',theory:'Quân bị ghim không thể hoặc không nên rời đường tấn công vì sẽ để lộ mục tiêu quan trọng phía sau.',task:'Thử phát triển Tượng và quan sát đường ghim.',fen:'4k3/8/8/8/8/8/4r3/4K2B w - - 0 1',from:'h1',to:'g2',answer:'Bg2'},
{id:'skewer',title:'Xiên quân',level:2,topic:'Chiến thuật',minutes:4,objective:'Phân biệt xiên quân với ghim quân.',theory:'Xiên quân tấn công quân giá trị cao trước; khi quân đó di chuyển, quân phía sau bị bắt.',task:'Phân tích đường chéo và tìm mục tiêu phía sau.',fen:'4k3/8/8/8/8/8/4q3/4K2B w - - 0 1',from:'h1',to:'g2',answer:'Bg2'},
{id:'trade',title:'Trao đổi quân có lợi',level:2,topic:'Chiến lược',minutes:5,objective:'Đánh giá trao đổi dựa trên giá trị và thế trận.',theory:'Không chỉ so sánh điểm quân; cần xét cấu trúc Tốt, hoạt động quân, Vua và mục tiêu chiến lược.',task:'Thực hành so sánh hai phương án trao đổi trong thế cờ.',fen:'4k3/8/8/8/8/8/4p3/3QK3 w - - 0 1',from:'d1',to:'e2',answer:'Qxe2'},
{id:'basic-mate',title:'Chiếu hết bằng quân cơ bản',level:2,topic:'Tàn cuộc',minutes:6,objective:'Hiểu cách phối hợp Vua và Hậu chiếu hết.',theory:'Đưa Vua đối phương về biên, dùng Hậu hạn chế ô thoát và Vua mình hỗ trợ.',task:'Thực hiện nước chiếu hết trong một nước.',fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',from:'g6',to:'g7',answer:'Qg7#'},
{id:'calculation',title:'Tính toán biến thể',level:3,topic:'Tư duy',minutes:7,objective:'Tính các nước bắt buộc trước khi chọn phương án.',theory:'Xem xét nước chiếu, bắt quân và đe dọa; sau mỗi nước ứng viên, tìm phản ứng mạnh nhất của đối thủ.',task:'Thực hiện nước chiếu và tính phản ứng tiếp theo.',fen:'4k3/8/8/8/8/8/4R3/4K3 w - - 0 1',from:'e2',to:'e7',answer:'Re7+'},
{id:'evaluation',title:'Đánh giá thế cờ',level:3,topic:'Tư duy',minutes:6,objective:'Đánh giá vật chất, Vua, cấu trúc Tốt và hoạt động quân.',theory:'Một đánh giá cân bằng cần xét vật chất, an toàn Vua, hoạt động quân, cấu trúc Tốt và sáng kiến.',task:'Chọn nước phát triển quân hợp lý và giải thích ý tưởng.',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',from:'b1',to:'c3',answer:'Nc3'},
{id:'pawn-structure',title:'Chiến lược quân Tốt',level:3,topic:'Chiến lược',minutes:7,objective:'Nhận diện Tốt cô lập, chồng và thông.',theory:'Cấu trúc Tốt quyết định ô yếu, cột mở, điểm đột phá và kế hoạch dài hạn.',task:'Thực hành đẩy Tốt tạo Tốt thông.',fen:'4k3/8/8/3P4/8/8/8/4K3 w - - 0 1',from:'d5',to:'d6',answer:'d6'},
{id:'king-attack',title:'Tấn công Vua',level:3,topic:'Chiến lược',minutes:7,objective:'Tập trung lực lượng và mở đường tấn công Vua.',theory:'Tấn công Vua cần ưu thế quân gần mục tiêu, đường mở và khả năng tạo đe dọa liên tiếp.',task:'Đưa Hậu vào vị trí tạo đe dọa chiếu.',fen:'r3k2r/ppp2ppp/2n5/3q4/8/2N5/PPP2PPP/R2QKB1R w KQkq - 0 1',from:'d1',to:'e2',answer:'Qe2'},
{id:'sacrifice',title:'Hy sinh quân',level:3,topic:'Chiến thuật',minutes:7,objective:'Đánh giá bù đắp cho vật chất hy sinh.',theory:'Hy sinh có thể đổi lấy tấn công, phát triển, cấu trúc Tốt hoặc lợi thế dài hạn; phải tính phản ứng tốt nhất.',task:'Tìm nước tạo đe dọa mạnh thay vì chỉ nhìn vật chất.',fen:'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1',from:'f3',to:'g5',answer:'Ng5'},
{id:'prophylaxis',title:'Phòng ngừa ý đồ đối thủ',level:3,topic:'Chiến lược',minutes:7,objective:'Dự đoán kế hoạch của đối phương trước khi hành động.',theory:'Prophylaxis là nhận diện và hạn chế ý đồ mạnh nhất của đối thủ, đồng thời cải thiện vị trí quân mình.',task:'Chọn nước ngăn đòn xâm nhập ở cột mở.',fen:'r3k2r/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R3K2R w KQkq - 0 1',from:'a1',to:'d1',answer:'Rd1'},
{id:'minor-pieces',title:'Chiến lược quân nhẹ',level:3,topic:'Chiến lược',minutes:6,objective:'So sánh sức mạnh Tượng và Mã theo cấu trúc.',theory:'Tượng mạnh ở thế mở và hai cánh; Mã có thể mạnh ở thế đóng, có ô tiền đồn ổn định.',task:'Đưa Mã đến ô tiền đồn.',fen:'4k3/8/8/3p4/2N5/8/8/4K3 w - - 0 1',from:'c4',to:'d6',answer:'Nd6+'},
{id:'positional',title:'Positional Play',level:4,topic:'Chiến lược vị trí',minutes:8,objective:'Cải thiện quân và khai thác điểm yếu lâu dài.',theory:'Chơi vị trí ưu tiên cải thiện quân tệ nhất, chiếm cột mở, ô tiền đồn và tạo mục tiêu bền vững.',task:'Đưa Xe vào cột mở để tăng hoạt động.',fen:'4k3/8/8/8/8/8/8/R3K2R w - - 0 1',from:'a1',to:'a8',answer:'Ra8+'},
{id:'dynamic',title:'Dynamic Advantage',level:4,topic:'Lợi thế động',minutes:8,objective:'Nhận diện sáng kiến và hoạt động quân.',theory:'Lợi thế động thường đến từ phát triển nhanh, Vua đối phương yếu, đường mở và các nước đi có tempo.',task:'Tạo đe dọa buộc đối phương phản ứng.',fen:'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1',from:'d2',to:'d3',answer:'d3'},
{id:'exchange-sac',title:'Hy sinh chất lượng',level:4,topic:'Chiến thuật nâng cao',minutes:9,objective:'Đánh giá hy sinh Xe lấy quân nhẹ.',theory:'Hy sinh chất lượng có thể đổi lấy cấu trúc Tốt, ô tiền đồn, tấn công hoặc hạn chế quân đối phương.',task:'Phân tích yếu tố bù đắp trước khi quyết định.',fen:'4k3/8/8/8/8/8/4p3/R3K2R w - - 0 1',from:'a1',to:'a8',answer:'Ra8+'},
{id:'pawn-complex',title:'Complex Pawn Structures',level:4,topic:'Cấu trúc Tốt',minutes:8,objective:'Lập kế hoạch theo cấu trúc Tốt phức tạp.',theory:'Chuỗi Tốt, Tốt treo và đa số Tốt ở cánh quyết định hướng chơi, điểm đột phá và ô yếu.',task:'Xác định điểm đột phá của Tốt.',fen:'4k3/8/8/2pp4/2PP4/8/8/4K3 w - - 0 1',from:'c4',to:'d5',answer:'cxd5'},
{id:'rook-endgame',title:'Rook Endgames',level:4,topic:'Tàn cuộc',minutes:9,objective:'Hiểu hoạt động Xe và Vua trong tàn cuộc Xe.',theory:'Xe hoạt động phía sau Tốt thông, Vua cần tham gia và thường ưu tiên hoạt động hơn giữ Tốt thụ động.',task:'Đưa Xe ra hàng hoạt động.',fen:'4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1',from:'a1',to:'a8',answer:'Ra8+'},
{id:'minor-endgame',title:'Minor Piece Endgames',level:4,topic:'Tàn cuộc',minutes:8,objective:'Đánh giá Tượng và Mã trong tàn cuộc.',theory:'Tượng có lợi khi Tốt ở hai cánh và thế mở; Mã hữu ích trong thế đóng và khi có ô tiền đồn.',task:'Đưa Vua tiến gần trung tâm.',fen:'4k3/8/8/8/8/8/4K3/8 w - - 0 1',from:'e2',to:'d3',answer:'Kd3'},
{id:'queen-endgame',title:'Queen Endgames',level:4,topic:'Tàn cuộc',minutes:8,objective:'Hiểu nguyên tắc an toàn Vua trong tàn cuộc Hậu.',theory:'Tàn cuộc Hậu có nhiều chiếu liên tục; cần bảo vệ Vua, tạo Tốt thông và tránh để đối thủ có perpetual check.',task:'Đưa Vua về ô an toàn hơn.',fen:'4k3/8/8/8/8/8/4K3/3Q4 w - - 0 1',from:'e2',to:'f3',answer:'Kf3'},
{id:'calculation-training',title:'Calculation Training',level:4,topic:'Tư duy',minutes:10,objective:'Tổ chức tính toán theo ứng viên và biến bắt buộc.',theory:'Liệt kê nước ứng viên, tính biến cưỡng bức, đánh giá thế cuối và kiểm tra lại nước đi trước khi quyết định.',task:'Tính nước chiếu trước khi thực hiện.',fen:'4k3/8/8/8/8/8/4R3/4K3 w - - 0 1',from:'e2',to:'e7',answer:'Re7+'},
{id:'classics',title:'Phân tích ván đấu kinh điển',level:5,topic:'Ván đấu',minutes:10,objective:'Đọc ý tưởng chiến lược trong ván đấu mẫu.',theory:'Phân tích ván kinh điển theo bối cảnh khai cuộc, kế hoạch trung cuộc, bước ngoặt và kỹ thuật tàn cuộc.',task:'Chọn nước phát triển quân và giải thích kế hoạch.',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',from:'g1',to:'f3',answer:'Nf3'},
{id:'master-strategy',title:'Tư duy chiến lược cấp cao',level:5,topic:'Chiến lược',minutes:10,objective:'Kết nối ưu thế nhỏ thành kế hoạch dài hạn.',theory:'Đại kiện tướng thường cải thiện quân, tạo điểm yếu, đổi quân đúng lúc và chuyển hóa ưu thế từng bước.',task:'Cải thiện quân đang kém hoạt động.',fen:'r3k2r/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R3K2R w KQkq - 0 1',from:'a1',to:'d1',answer:'Rd1'},
{id:'deep-lines',title:'Tính toán biến thể dài',level:5,topic:'Tư duy',minutes:10,objective:'Tính sâu nhưng giữ được độ chính xác.',theory:'Tính theo cây biến thể, ưu tiên nước bắt buộc và đánh giá vị trí cuối cùng thay vì dừng ở một nước đẹp.',task:'Thực hiện nước chiếu và tính phản ứng của đối thủ.',fen:'4k3/8/8/8/8/8/4R3/4K3 w - - 0 1',from:'e2',to:'e7',answer:'Re7+'},
{id:'convert',title:'Kỹ thuật chuyển hóa ưu thế',level:5,topic:'Kỹ thuật',minutes:9,objective:'Chuyển lợi thế vật chất hoặc vị trí thành chiến thắng.',theory:'Đổi quân có lợi, hạn chế phản công, cải thiện Vua và tạo Tốt thông là các kỹ thuật quan trọng.',task:'Đưa Vua tiến vào trung tâm trong tàn cuộc.',fen:'4k3/8/8/8/8/8/4K3/8 w - - 0 1',from:'e2',to:'d3',answer:'Kd3'},
{id:'defence',title:'Kỹ thuật phòng thủ',level:5,topic:'Kỹ thuật',minutes:9,objective:'Tìm nguồn lực phòng thủ trong thế bất lợi.',theory:'Phòng thủ chủ động tìm chiếu, đổi quân, tạo phản công và xây dựng pháo đài khi cần.',task:'Tìm nước phòng thủ tích cực và tránh thụ động.',fen:'4k3/8/8/8/8/8/4R3/4K3 b - - 0 1',from:'e8',to:'d7',answer:'Kd7'},
];
const openingGroups = [
{group:'Khai cuộc của Trắng',items:[
{name:'Italian Game',eco:'C50–C59',moves:'1.e4 e5 2.Nf3 Nc6 3.Bc4',idea:'Phát triển nhanh, hướng Tượng vào f7 và kiểm soát trung tâm.',pros:'Dễ hiểu, nhiều kế hoạch tấn công và phát triển.',cons:'Đen có nhiều cách cân bằng nếu chơi chính xác.'},
{name:'Ruy Lopez',eco:'C60–C99',moves:'1.e4 e5 2.Nf3 Nc6 3.Bb5',idea:'Gây áp lực lên Mã c6 và trung tâm e5.',pros:'Giàu chiến lược, phù hợp nhiều trình độ.',cons:'Lý thuyết rộng, nhiều biến thể dài.'},
{name:'Scotch Game',eco:'C45',moves:'1.e4 e5 2.Nf3 Nc6 3.d4',idea:'Mở trung tâm sớm, tạo thế trận chủ động.',pros:'Phát triển tự nhiên và dễ tạo thế mở.',cons:'Đen có thể giải tỏa trung tâm bằng phát triển chính xác.'},
{name:"King's Gambit",eco:'C30–C39',moves:'1.e4 e5 2.f4',idea:'Hy sinh Tốt để mở cột f và giành nhịp phát triển.',pros:'Tạo thế trận chiến thuật và chủ động.',cons:'Vua Trắng có thể yếu, cần tính toán.'},
{name:'Vienna Game',eco:'C25–C29',moves:'1.e4 e5 2.Nc3',idea:'Phát triển Mã linh hoạt, chuẩn bị f4 hoặc Bc4.',pros:'Linh hoạt và ít ép buộc.',cons:'Cần hiểu các cấu trúc trung tâm khác nhau.'},
{name:"Queen's Gambit",eco:'D06–D69',moves:'1.d4 d5 2.c4',idea:'Gây áp lực lên Tốt d5 và tranh quyền kiểm soát trung tâm.',pros:'Nền tảng chiến lược vững chắc.',cons:'Đen có nhiều hệ thống phòng thủ khác nhau.'},
{name:'London System',eco:'D02',moves:'1.d4 d5 2.Bf4',idea:'Phát triển Tượng f4 và xây dựng cấu trúc chắc chắn.',pros:'Dễ học kế hoạch, có thể dùng trước nhiều hệ thống.',cons:'Có thể thiếu sức ép nếu triển khai máy móc.'},
{name:'English Opening',eco:'A10–A39',moves:'1.c4',idea:'Kiểm soát trung tâm từ cánh và chuyển cấu trúc linh hoạt.',pros:'Nhiều lựa chọn chuyển vị.',cons:'Cần hiểu các cấu trúc d4 và ...d5.'},
{name:'Réti Opening',eco:'A04–A09',moves:'1.Nf3 d5 2.c4',idea:'Phát triển linh hoạt và gây áp lực trung tâm từ xa.',pros:'Khó bị chuẩn bị một biến duy nhất.',cons:'Đòi hỏi hiểu biết chiến lược.'},
{name:'Catalan Opening',eco:'E00–E09',moves:'1.d4 Nf6 2.c4 e6 3.g3',idea:'Tượng g2 gây áp lực dài hạn lên đường chéo lớn.',pros:'Sức ép vị trí bền vững.',cons:'Có thể cần kiên nhẫn và lý thuyết.'},
{name:"King's Indian Attack",eco:'A07–A08',moves:'1.Nf3 d5 2.g3',idea:'Xây dựng hệ thống với g3, Bg2, d3 và e4.',pros:'Kế hoạch dễ nhận diện.',cons:'Có thể nhường không gian trung tâm.'}
]},
{group:'Đen trước 1.e4',items:[
{name:'Sicilian Defense',eco:'B20–B99',moves:'1.e4 c5',idea:'Phản công bất đối xứng, tạo thế trận năng động.',pros:'Cơ hội thắng cao ở thế phức tạp.',cons:'Lý thuyết rất rộng.'},
{name:'French Defense',eco:'C00–C19',moves:'1.e4 e6 2.d4 d5',idea:'Tấn công trung tâm Trắng bằng ...d5 và phản công cấu trúc.',pros:'Cấu trúc rõ, phản công có hệ thống.',cons:'Tượng c8 đôi khi bị hạn chế.'},
{name:'Caro-Kann Defense',eco:'B10–B19',moves:'1.e4 c6 2.d4 d5',idea:'Xây dựng trung tâm vững chắc và phát triển an toàn.',pros:'Chắc chắn, ít rủi ro cấu trúc.',cons:'Đôi khi chậm và nhường không gian.'},
{name:'Pirc Defense',eco:'B06–B09',moves:'1.e4 d6 2.d4 Nf6 3.Nc3 g6',idea:'Cho Trắng xây trung tâm rồi phản công.',pros:'Linh hoạt, nhiều cơ hội phản công.',cons:'Cần phòng thủ chính xác trước tấn công không gian.'},
{name:'Scandinavian Defense',eco:'B01',moves:'1.e4 d5',idea:'Thách thức trung tâm ngay lập tức.',pros:'Ý tưởng trực tiếp, dễ tiếp cận.',cons:'Hậu có thể bị phát triển với tempo.'},
{name:'Alekhine Defense',eco:'B02–B05',moves:'1.e4 Nf6',idea:'Khiêu khích Tốt Trắng tiến lên rồi phản công.',pros:'Tạo cấu trúc bất thường.',cons:'Có thể bị ép không gian.'},
{name:'Modern Defense',eco:'B06',moves:'1.e4 g6',idea:'Phát triển Tượng g7 và phản công trung tâm.',pros:'Linh hoạt và tránh lý thuyết chính.',cons:'Dễ bị thiếu không gian nếu chậm phản công.'}
]},
{group:'Đen trước 1.d4',items:[
{name:"Queen's Gambit Declined",eco:'D30–D69',moves:'1.d4 d5 2.c4 e6',idea:'Giữ trung tâm và phát triển chắc chắn.',pros:'Cấu trúc vững, chiến lược phong phú.',cons:'Tượng c8 cần được giải phóng.'},
{name:'Nimzo-Indian Defense',eco:'E20–E59',moves:'1.d4 Nf6 2.c4 e6 3.Nc3 Bb4',idea:'Ghim Mã c3 và tạo áp lực cấu trúc.',pros:'Đấu tranh chiến lược sâu.',cons:'Có thể phải nhường cặp Tượng.'},
{name:"King's Indian Defense",eco:'E60–E99',moves:'1.d4 Nf6 2.c4 g6 3.Nc3 Bg7',idea:'Cho Trắng không gian rồi phản công cánh Vua.',pros:'Cơ hội tấn công mạnh.',cons:'Cần hiểu thời điểm phản công.'},
{name:'Grünfeld Defense',eco:'D70–D99',moves:'1.d4 Nf6 2.c4 g6 3.Nc3 d5',idea:'Tấn công trung tâm Tốt lớn của Trắng bằng quân.',pros:'Năng động, phản công trực tiếp.',cons:'Lý thuyết và tính toán phức tạp.'},
{name:'Slav Defense',eco:'D10–D19',moves:'1.d4 d5 2.c4 c6',idea:'Bảo vệ d5 và mở đường cho Tượng c8.',pros:'Cấu trúc vững và phát triển tự nhiên.',cons:'Có thể cần xử lý áp lực trung tâm.'},
{name:'Semi-Slav Defense',eco:'D43–D49',moves:'1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 e6',idea:'Kết hợp cấu trúc Slav và ...e6.',pros:'Nhiều cơ hội phản công chiến thuật.',cons:'Một số biến có lý thuyết rất sâu.'},
{name:'Dutch Defense',eco:'A80–A99',moves:'1.d4 f5',idea:'Kiểm soát e4 và tạo thế bất đối xứng.',pros:'Kế hoạch rõ ràng và chủ động.',cons:'Ô e6 và an toàn Vua cần chú ý.'},
{name:'Benoni Defense',eco:'A60–A79',moves:'1.d4 Nf6 2.c4 c5 3.d5 e6',idea:'Chấp nhận thiếu không gian để có phản công cánh Hậu.',pros:'Thế trận bất đối xứng và năng động.',cons:'Đòi hỏi chính xác khi bị ép không gian.'}
]}
];
const sanToUci=(san:string)=>san;
export function AcademyPage(){
 const [selected,setSelected]=useState(lessonData[0].id); const [fen,setFen]=useState(lessonData[0].fen); const [done,setDone]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('bach-academy-v2')||'[]')}catch{return []}});
 const [feedback,setFeedback]=useState('Đọc mục tiêu và thực hiện nước đi trên bàn cờ.'); const [xp,setXp]=useState(()=>Number(localStorage.getItem('bach-academy-xp')||0));
 const lesson=lessonData.find(x=>x.id===selected)||lessonData[0]; const [solved,setSolved]=useState(false);
 const select=(l:Lesson)=>{setSelected(l.id);setFen(l.fen);setSolved(false);setFeedback('Đọc mục tiêu và thực hiện nước đi trên bàn cờ.');};
 const completed=done.includes(lesson.id);
 const drop=({sourceSquare,targetSquare}:any)=>{if(!targetSquare||solved)return false; if(sourceSquare!==lesson.from||targetSquare!==lesson.to){setFeedback('Chưa đúng nước đi mục tiêu. Hãy xem lại lý thuyết và thử lại.');return false;}try{const g=new Chess(fen);const m=g.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:'q'});if(!m)return false;setFen(g.fen());setSolved(true);setFeedback(`Chính xác: ${m.san}. ${lesson.theory}`);if(!done.includes(lesson.id)){const n=[...done,lesson.id];setDone(n);localStorage.setItem('bach-academy-v2',JSON.stringify(n));setXp(v=>{localStorage.setItem('bach-academy-xp',String(v+25));return v+25;});}return true;}catch{return false;}};
 const pct=Math.round(done.length/lessonData.length*100);
 return <section className="academy-v2">
  <div className="academy-v2-hero"><div><div className="eyebrow">BÁCH'S CHESS ACADEMY · 5 LEVELS</div><h2>Học cờ vua theo lộ trình.</h2><p>Học lý thuyết, thực hành trên bàn cờ và tích lũy kinh nghiệm qua từng bài.</p></div><div className="academy-v2-stats"><b>{done.length}/{lessonData.length}</b><span>Bài hoàn thành</span><b>{xp} XP</b><span>Kinh nghiệm</span></div></div>
  <div className="academy-v2-progress"><span style={{width:`${pct}%`}}/></div>
  <div className="academy-v2-levels">{levels.map((l,i)=><div key={l.name} className={`academy-level-card ${lesson.level===i+1?'active':''}`}><span>LEVEL {i+1}</span><b>{l.name}</b><strong>{l.vi}</strong><small>{lessonData.filter(x=>x.level===i+1&&done.includes(x.id)).length}/{lessonData.filter(x=>x.level===i+1).length} bài · {l.desc}</small></div>)}</div>
  <div className="academy-v2-layout"><aside className="academy-v2-list"><div className="academy-v2-list-title">GIÁO TRÌNH</div>{levels.map((l,i)=><div className="academy-v2-group" key={l.name}><b>LEVEL {i+1} · {l.name}</b>{lessonData.filter(x=>x.level===i+1).map(x=><button key={x.id} className={x.id===selected?'active':''} onClick={()=>select(x)}><span>{done.includes(x.id)?'✓':'○'}</span>{x.title}<small>{x.minutes} phút</small></button>)}</div>)}</aside>
   <div className="academy-v2-work"><section className="academy-v2-theory"><div className="eyebrow">{levels[lesson.level-1].name} · {lesson.topic}</div><h3>{lesson.title}</h3><div className="academy-v2-objective"><b>MỤC TIÊU</b><p>{lesson.objective}</p></div><h4>Lý thuyết</h4><p>{lesson.theory}</p><div className={`academy-v2-feedback ${solved?'success':''}`}>{feedback}</div><div className="academy-v2-actions"><button onClick={()=>{setFen(lesson.fen);setSolved(false);setFeedback('Đã đặt lại bài tập. Hãy thử lại.')}}>↻ Làm lại</button><button disabled={!solved} onClick={()=>{const next=lessonData[lessonData.findIndex(x=>x.id===lesson.id)+1];if(next)select(next)}}>Bài tiếp theo →</button></div></section>
    <section className="academy-v2-board"><div><b>THỰC HÀNH</b><span>{completed?'ĐÃ HOÀN THÀNH':`${lesson.minutes} PHÚT`}</span></div><Chessboard options={{position:fen,boardOrientation:'white',onPieceDrop:drop,allowDragging:!solved,showNotation:true,animationDurationInMs:180}}/><small>{lesson.task}</small></section></div>
  </div>
 </section>;
}
type OpeningPly = { san:string; uci:string; color:'w'|'b'; fen:string };
function buildOpeningLine(pgnLine:string){
 const position=new Chess();const moves:OpeningPly[]=[];let error='';
 const tokens=pgnLine.replace(/\d+\.(?:\.\.)?/g,' ').replace(/1-0|0-1|1\/2-1\/2|\*/g,' ').trim().split(/\s+/).filter(Boolean);
 for(const token of tokens){
  try{const move=position.move(token);if(!move){error='Không thể xác thực toàn bộ chuỗi nước đi: '+token;break;}moves.push({san:move.san,uci:move.from+move.to+(move.promotion||''),color:move.color,fen:position.fen()});}
  catch{error='Chuỗi biến thể có nước không hợp lệ: '+token;break;}
 }
 return {moves,error};
}
function applyOpeningReplies(fen:string,cursor:number,line:OpeningPly[],userColor:'w'|'b'){
 const position=new Chess(fen),played:string[]=[];let next=cursor;
 while(next<line.length&&line[next].color!==userColor){const move=position.move(line[next].san);if(!move)break;played.push(move.san);next++;}
 return {fen:position.fen(),cursor:next,played};
}
export function OpeningExplorer({onAnalyze}:{onAnalyze?:(fen:string)=>void}){
 const [group,setGroup]=useState(0),[selected,setSelected]=useState<any>(openingGroups[0].items[0]);
 const [started,setStarted]=useState(false),[fen,setFen]=useState(new Chess().fen()),[moves,setMoves]=useState<string[]>([]);
 const [cursor,setCursor]=useState(0),[userColor,setUserColor]=useState<'w'|'b'>('w');
 const [status,setStatus]=useState('Chọn một khai cuộc để tìm hiểu trước khi bắt đầu thực hành.');
 const [showHint,setShowHint]=useState(false),[orientation,setOrientation]=useState<'white'|'black'>('white'),[freePlay,setFreePlay]=useState(false);
 const lineData=useMemo(()=>buildOpeningLine(selected.moves),[selected]),line=lineData.moves,nextMove=line[cursor];
 const targetSan=nextMove?.san||'',targetSide=nextMove?.color==='w'?'Trắng':'Đen';
 const shownMoves=moves.map((m,i)=>({number:Math.floor(i/2)+1,side:i%2===0?'w':'b',san:m}));
 const pct=line.length?Math.min(100,Math.round(cursor/line.length*100)):0;
 const pickGroup=(index:number)=>{
  const first=openingGroups[index].items[0];setGroup(index);setSelected(first);setStarted(false);setFen(new Chess().fen());setMoves([]);setCursor(0);
  setStatus('Đã chọn nhóm. Hãy chọn một khai cuộc để đọc giới thiệu và mục tiêu.');setShowHint(false);setFreePlay(false);
 };
 const pickOpening=(item:any)=>{
  setSelected(item);setStarted(false);setFen(new Chess().fen());setMoves([]);setCursor(0);
  setStatus('Đã chọn '+item.name+'. Đọc ý tưởng và tác dụng, sau đó bấm Bắt đầu bài học.');setShowHint(false);setFreePlay(false);
 };
 const resetLesson=()=>{
  const auto=applyOpeningReplies(new Chess().fen(),0,line,userColor);
  setFen(auto.fen);setCursor(auto.cursor);setMoves(auto.played);
  setStatus(auto.played.length?'Đối thủ đã đi '+auto.played.join(' ')+' theo biến mẫu. Đến lượt bạn.':'Bắt đầu từ vị trí ban đầu. Hãy thực hiện nước đi được hướng dẫn.');
  setShowHint(false);setFreePlay(false);
 };
 const startLesson=()=>{
  if(lineData.error||!line.length){setStatus(lineData.error||'Khai cuộc này chưa có biến thể mẫu hợp lệ.');return;}
  const side:'w'|'b'=group===0?'w':'b';
  setUserColor(side);setOrientation(side==='w'?'white':'black');setStarted(true);setFreePlay(false);setShowHint(false);
  const auto=applyOpeningReplies(new Chess().fen(),0,line,side);
  setFen(auto.fen);setCursor(auto.cursor);setMoves(auto.played);
  setStatus(auto.played.length?'Đối thủ đã đi '+auto.played.join(' ')+'. Hãy đi nước tiếp theo của bạn.':'Bạn đi trước. Hãy bắt đầu bằng nước đầu tiên của biến thể.');
 };
 const drop=({sourceSquare,targetSquare}:any)=>{
  if(!targetSquare)return false;
  try{
   const position=new Chess(fen),move=position.move({from:sourceSquare as Square,to:targetSquare as Square,promotion:'q'});
   if(!move)return false;
   const uci=move.from+move.to+(move.promotion||'');
   if(!freePlay&&nextMove&&move.color===userColor&&uci!==nextMove.uci){setStatus('Nước đi hợp lệ nhưng chưa đúng bài học. Hãy thử '+targetSan+' hoặc bật chế độ Tự do để khám phá.');return false;}
   if(!freePlay&&nextMove&&move.color!==userColor){setStatus('Đây là lượt của '+(userColor==='w'?'Trắng':'Đen')+'.');return false;}
   let nextCursor=cursor;const played=[...moves,move.san];
   if(!freePlay&&nextMove&&uci===nextMove.uci)nextCursor++;
   const auto=freePlay||nextCursor>=line.length?{fen:position.fen(),cursor:nextCursor,played:[]}:applyOpeningReplies(position.fen(),nextCursor,line,userColor);
   setFen(auto.fen);setCursor(auto.cursor);setMoves([...played,...auto.played]);setShowHint(false);
   if(!freePlay&&auto.cursor>=line.length)setStatus('Hoàn thành biến thể! Bạn đã đi hết chuỗi khai cuộc mẫu. Hãy chọn Tự do để tiếp tục khám phá.');
   else setStatus(auto.played.length?'Chính xác! Đối thủ đáp lại '+auto.played.join(' ')+'. Đến lượt bạn.':'Chính xác! Nước đi đã được ghi nhận.');
   return true;
  }catch{return false;}
 };
 const toggleFreePlay=()=>{setFreePlay(v=>!v);setShowHint(false);setStatus(freePlay?'Đã quay lại chế độ theo bài.':'Đã bật chế độ tự do: bạn có thể thử mọi nước hợp lệ trong thế cờ hiện tại.');};
 return <section className="opening-page">
  {!started?<><div className="opening-hero opening-course-hero"><div className="eyebrow">BÁCH'S CHESS · OPENING ACADEMY</div><h2>Học khai cuộc từ những nước đi đầu tiên.</h2><p>Đừng học thuộc lòng nước đi. Hãy hiểu vì sao phải chiếm trung tâm, phát triển quân, bảo vệ Vua và xây dựng kế hoạch trước khi bước vào trung cuộc.</p><div className="opening-purpose-chips"><span>01 · KIỂM SOÁT TRUNG TÂM</span><span>02 · PHÁT TRIỂN QUÂN</span><span>03 · AN TOÀN VUA</span></div></div>
   <div className="opening-why-grid">
    <article><span>♟</span><b>Khai cuộc là gì?</b><p>Giai đoạn đầu ván cờ, khi hai bên đưa quân ra vị trí hoạt động, tranh chấp trung tâm và chuẩn bị kế hoạch trung cuộc.</p></article>
    <article><span>⌖</span><b>Khai cuộc có tác dụng gì?</b><p>Giúp quân phát triển hài hòa, kiểm soát ô quan trọng, bảo vệ Vua và tránh mất nhịp hoặc mắc sai lầm sớm.</p></article>
    <article><span>♜</span><b>Học thế nào cho đúng?</b><p>Hiểu ý tưởng và kế hoạch trước, sau đó luyện các nước mẫu. Không chỉ ghi nhớ tên biến thể hay chuỗi SAN.</p></article>
   </div>
   <div className="opening-course-toolbar"><div><small>CHƯƠNG TRÌNH KHAI CUỘC</small><h3>Chọn nhóm và bài học</h3></div><span>{openingGroups.reduce((n,g)=>n+g.items.length,0)} khai cuộc</span></div>
   <div className="opening-tabs">{openingGroups.map((g,i)=><button className={group===i?'active':''} onClick={()=>pickGroup(i)} key={g.group}>{g.group}</button>)}</div>
   <div className="opening-course-grid">
    <aside className="opening-list"><div className="opening-list-title">DANH SÁCH KHAI CUỘC</div>{openingGroups[group].items.map(item=><button key={item.name} className={selected.name===item.name?'active':''} onClick={()=>pickOpening(item)}><b>{item.name}</b><small>ECO {item.eco}</small></button>)}</aside>
    <article className="opening-course-detail">
     <div className="opening-detail-head"><div><span>ECO {selected.eco}</span><h3>{selected.name}</h3></div><span className="opening-level-pill">{group===0?'BẠN CẦM TRẮNG':'BẠN CẦM ĐEN'}</span></div>
     <div className="opening-course-explain"><div><small>Ý TƯỞNG CỐT LÕI</small><p>{selected.idea}</p></div><div><small>TÁC DỤNG KHI ÁP DỤNG</small><p>{selected.pros}</p></div><div><small>ĐIỂM CẦN CẨN TRỌNG</small><p>{selected.cons}</p></div></div>
     <div className="opening-course-line"><small>BIẾN THỂ MẪU</small><b>{selected.moves}</b><span>{line.length} nửa nước đi đã kiểm tra luật. {lineData.error?'Có lỗi trong biến thể: '+lineData.error:'Chuỗi nước đi hợp lệ theo chess.js.'}</span></div>
     <div className="opening-lesson-purpose"><b>Bạn sẽ học được gì?</b><p>Sau bài này, bạn có thể giải thích mục đích của các nước đi, nhận diện kế hoạch cơ bản và biết bên nào cần phát triển quân hoặc phản công.</p></div>
     <button className="opening-start-button" disabled={!!lineData.error||!line.length} onClick={startLesson}>Bắt đầu bài học trên bàn cờ <span>→</span></button>
    </article>
   </div>
  </>:<>
   <div className="opening-practice-top"><button onClick={()=>setStarted(false)}>← Chọn bài học khác</button><div><small>OPENING ACADEMY · ĐANG THỰC HÀNH</small><h2>{selected.name}</h2></div><span className="opening-level-pill">{userColor==='w'?'BẠN CẦM TRẮNG':'BẠN CẦM ĐEN'}</span></div>
   <div className="opening-practice-layout">
    <div className="opening-large-board-card">
     <div className="opening-large-board-head"><div><small>BÀN CỜ THỰC HÀNH</small><b>{selected.name} · ECO {selected.eco}</b></div><span>{Math.floor(cursor/2)+1}{nextMove?' · Lượt '+targetSide:' · Hoàn thành biến mẫu'}</span></div>
     <div className="opening-large-board"><Chessboard options={{position:fen,boardOrientation:orientation,showNotation:true,allowDragging:true,onPieceDrop:drop,animationDurationInMs:180,arrows:showHint&&nextMove?[{startSquare:nextMove.uci.slice(0,2),endSquare:nextMove.uci.slice(2,4),color:'rgba(41,155,82,.85)'}]:[],boardStyle:{borderRadius:12,boxShadow:'0 18px 45px #0004'}}}/></div>
     <div className="opening-board-controls"><button onClick={()=>setOrientation(v=>v==='white'?'black':'white')}>⇅ Xoay bàn cờ</button><button onClick={resetLesson}>↻ Bắt đầu lại từ đầu</button><button onClick={toggleFreePlay}>{freePlay?'Theo bài học':'Chế độ tự do'}</button></div>
    </div>
    <aside className="opening-guide-panel">
     <div className="opening-guide-status"><small>HƯỚNG DẪN TỪNG NƯỚC</small><b>{cursor>=line.length?'Đã hoàn thành bài mẫu':'Bước '+Math.min(line.length,cursor+1)+' / '+line.length}</b><div><i style={{width:pct+'%'}}/></div></div>
     <article className="opening-guide-current"><small>{freePlay?'FREE PLAY':nextMove?'NƯỚC TIẾP THEO CỦA '+targetSide.toUpperCase():'KẾT THÚC BIẾN MẪU'}</small><h3>{freePlay?'Tự do khám phá':nextMove?nextMove.san:'Hoàn thành!'}</h3><p>{freePlay?'Thử các nước hợp lệ và quan sát sự thay đổi của cấu trúc quân.':nextMove?'Hãy tìm nước '+targetSan+'. Mục tiêu là hiểu ý tưởng của nước đi, không chỉ sao chép ký hiệu.':'Bạn đã đi hết chuỗi nước mẫu. Hãy chuyển sang chế độ tự do để tiếp tục.'}</p>
      {nextMove&&!freePlay&&<div className="opening-guide-hint"><b>Gợi ý</b><span>{showHint?'Mũi tên xanh chỉ từ ô '+nextMove.uci.slice(0,2)+' đến '+nextMove.uci.slice(2,4)+'. Hãy thử thực hiện nước đi này trên bàn cờ.':'Bạn có thể bật gợi ý để xem nước mẫu cần tìm.'}</span></div>}
      <div className="opening-guide-actions">{nextMove&&!freePlay&&<button onClick={()=>setShowHint(v=>!v)}>{showHint?'Ẩn gợi ý':'Hiện gợi ý nước đi'}</button>}<button onClick={resetLesson}>Bắt đầu lại</button></div>
     </article>
     <article className="opening-guide-panel"><small>VÌ SAO KHAI CUỘC NÀY QUAN TRỌNG?</small><p>{selected.idea}</p><p>{selected.pros}</p></article>
     <article className="opening-guide-panel"><small>LỊCH SỬ NƯỚC ĐI</small><div className="opening-practice-moves">{shownMoves.map((m,i)=><span key={i}>{m.number}{m.side==='b'?'...':'.'} {m.san}</span>)}</div><div className="opening-live-status">{status}</div><button className="opening-analyze-button" onClick={()=>onAnalyze?.(fen)}>⌁ Phân tích vị trí này bằng Stockfish</button></article>
     <button className="opening-back-library" onClick={()=>setStarted(false)}>← Trở về thư viện khai cuộc</button>
    </aside>
   </div>
  </>}
 </section>;
}
